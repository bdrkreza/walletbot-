"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/custom-categories";
import { bn, taka, todayDhaka } from "@/lib/format";
import type { T } from "@/lib/i18n";
import { actionT } from "@/lib/i18n-action";
import { getSettings, getTransactions } from "@/lib/queries";
import { addSalaryIfDue, resumeFrom, SALARY_CATEGORY, salaryDate } from "@/lib/salary";

export interface SaveBudgetResult {
  ok: boolean;
  message: string;
}

/** Sets (or, with null or 0, removes) one expense category's monthly budget. */
export async function saveBudget(name: string, amount: number | null): Promise<SaveBudgetResult> {
  const t = await actionT();
  const catalog = await getCatalog();
  if (!catalog.names("expense").includes(name)) {
    return { ok: false, message: t("ক্যাটাগরিটি পাওয়া যায়নি।", "Category not found.") };
  }
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount >= 1e9)) {
    return { ok: false, message: t("অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।", "That amount isn't valid. Enter numbers only.") };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("categories").upsert(
    {
      name,
      kind: "expense",
      color: catalog.colorFor(name),
      monthly_budget: amount && amount > 0 ? Math.round(amount * 100) / 100 : null,
    },
    { onConflict: "user_id,name" },
  );

  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };

  revalidatePath("/[lang]/budget", "page");
  revalidatePath("/[lang]/dashboard", "page");
  return { ok: true, message: amount ? t("বাজেট সেভ হয়েছে।", "Budget saved.") : t("বাজেট সরিয়ে দেওয়া হয়েছে।", "Budget removed.") };
}

const NEED_SQL = (t: T) => t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.");

function revalidateMoney() {
  revalidatePath("/[lang]/budget", "page");
  revalidatePath("/[lang]/dashboard", "page");
  revalidatePath("/[lang]", "page");
  revalidatePath("/[lang]/voice", "page");
}

const validAmount = (n: number | null) => n === null || (Number.isFinite(n) && n >= 0 && n < 1e9);
const money = (n: number) => Math.round(n * 100) / 100;

/** Sets (or, with null or 0, removes) the total spending limit for a month. */
export async function saveMonthlyBudget(amount: number | null): Promise<SaveBudgetResult> {
  const t = await actionT();
  if (!validAmount(amount)) return { ok: false, message: t("অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।", "That amount isn't valid. Enter numbers only.") };

  const supabase = await createClient();
  if ((await getSettings(supabase)).missing) return { ok: false, message: NEED_SQL(t) };

  const { error } = await supabase.from("user_settings").upsert(
    { monthly_budget: amount && amount > 0 ? money(amount) : null, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };

  revalidateMoney();
  return {
    ok: true,
    message: amount
      ? t("মাসের মোট বাজেট সেভ হয়েছে।", "Monthly budget saved.")
      : t("মাসের মোট বাজেট সরিয়ে দেওয়া হয়েছে।", "Monthly budget removed."),
  };
}

/** Turns the automatic monthly salary on (amount and day) or off (null). */
export async function saveSalary(amount: number | null, day: number): Promise<SaveBudgetResult> {
  const t = await actionT();
  if (!validAmount(amount)) return { ok: false, message: t("অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।", "That amount isn't valid. Enter numbers only.") };
  const on = amount !== null && amount > 0;
  if (on && !(Number.isInteger(day) && day >= 1 && day <= 31)) {
    return { ok: false, message: t("তারিখ ১ থেকে ৩১ এর মধ্যে দিন।", "Enter a day from 1 to 31.") };
  }

  const supabase = await createClient();
  // The login checked here (its signature), without a round trip to the auth server.
  const { data: auth } = await supabase.auth.getClaims();
  const user = auth?.claims.sub ? { id: auth.claims.sub } : null;
  if (!user) return { ok: false, message: t("আবার লগইন করুন।", "Please log in again.") };
  const settings = await getSettings(supabase);
  if (settings.missing) return { ok: false, message: NEED_SQL(t) };

  if (!on) {
    const { error } = await supabase
      .from("user_settings")
      .upsert(
        { salary_amount: null, salary_day: null, updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
    revalidateMoney();
    return { ok: true, message: t("বেতন নিজে থেকে যোগ হওয়া বন্ধ হয়েছে।", "Automatic salary turned off.") };
  }

  // If this month's salary is already in (entered by hand), start from next month.
  const today = todayDhaka();
  const month = today.slice(0, 7);
  const rows = await getTransactions(supabase, month);
  const alreadyIn = rows.some((r) => r.kind === "income" && r.category?.name === SALARY_CATEGORY);

  const { error } = await supabase.from("user_settings").upsert(
    {
      salary_amount: money(amount),
      salary_day: day,
      // This month's salary is in already: start from next month. Turned back on after being off:
      // start from this month, not adding the months it was off for. Only changed (amount or
      // day): carry on as before.
      ...(alreadyIn
        ? { salary_last_month: month }
        : !settings.salaryAmount
          ? { salary_last_month: resumeFrom(settings.salaryLastMonth, today) }
          : {}),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };

  const { added } = await addSalaryIfDue(supabase, user.id);
  revalidateMoney();

  if (added) return { ok: true, message: t(`সেভ হয়েছে। এ মাসের বেতন ${taka(added)} যোগ করা হলো।`, `Saved. This month's salary of ${taka(added, "en")} was added.`) };
  if (alreadyIn) {
    return { ok: true, message: t(
        "সেভ হয়েছে। এ মাসের বেতন আগেই আছে, পরের মাস থেকে নিজে থেকে যোগ হবে।",
        "Saved. This month's salary is already in; it will be added automatically from next month.",
      ) };
  }
  if (today < salaryDate(month, day)) {
    return { ok: true, message: t(`সেভ হয়েছে। প্রতি মাসের ${bn(day)} তারিখে বেতন নিজে থেকে যোগ হবে।`, `Saved. Your salary will be added automatically on day ${day} of each month.`) };
  }
  return { ok: true, message: t("সেভ হয়েছে।", "Saved.") };
}
