"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/custom-categories";
import { bn, taka, todayDhaka } from "@/lib/format";
import { getSettings, getTransactions } from "@/lib/queries";
import { addSalaryIfDue, SALARY_CATEGORY, salaryDate } from "@/lib/salary";

export interface SaveBudgetResult {
  ok: boolean;
  message: string;
}

/** Sets (or, with null or 0, removes) one expense category's monthly budget. */
export async function saveBudget(name: string, amount: number | null): Promise<SaveBudgetResult> {
  const catalog = await getCatalog();
  if (!catalog.names("expense").includes(name)) {
    return { ok: false, message: "ক্যাটাগরিটি পাওয়া যায়নি।" };
  }
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount >= 1e9)) {
    return { ok: false, message: "অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।" };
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

  if (error) return { ok: false, message: "সেভ হয়নি। আবার চেষ্টা করুন।" };

  revalidatePath("/budget");
  revalidatePath("/dashboard");
  return { ok: true, message: amount ? "সীমা সেভ হয়েছে।" : "সীমা তুলে দেওয়া হয়েছে।" };
}

const NEED_SQL = "ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।";

function revalidateMoney() {
  revalidatePath("/budget");
  revalidatePath("/dashboard");
  revalidatePath("/entries");
  revalidatePath("/voice");
}

const validAmount = (n: number | null) => n === null || (Number.isFinite(n) && n >= 0 && n < 1e9);
const money = (n: number) => Math.round(n * 100) / 100;

/** Sets (or, with null or 0, removes) the total spending limit for a month. */
export async function saveMonthlyBudget(amount: number | null): Promise<SaveBudgetResult> {
  if (!validAmount(amount)) return { ok: false, message: "অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।" };

  const supabase = await createClient();
  if ((await getSettings(supabase)).missing) return { ok: false, message: NEED_SQL };

  const { error } = await supabase.from("user_settings").upsert(
    { monthly_budget: amount && amount > 0 ? money(amount) : null, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, message: "সেভ হয়নি। আবার চেষ্টা করুন।" };

  revalidateMoney();
  return { ok: true, message: amount ? "মাসের মোট বাজেট সেভ হয়েছে।" : "মাসের মোট বাজেট তুলে দেওয়া হয়েছে।" };
}

/** Turns the automatic monthly salary on (amount and day) or off (null). */
export async function saveSalary(amount: number | null, day: number): Promise<SaveBudgetResult> {
  if (!validAmount(amount)) return { ok: false, message: "অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।" };
  const on = amount !== null && amount > 0;
  if (on && !(Number.isInteger(day) && day >= 1 && day <= 31)) {
    return { ok: false, message: "তারিখ ১ থেকে ৩১ এর মধ্যে দিন।" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "আবার লগইন করুন।" };
  if ((await getSettings(supabase)).missing) return { ok: false, message: NEED_SQL };

  if (!on) {
    const { error } = await supabase
      .from("user_settings")
      .upsert(
        { salary_amount: null, salary_day: null, updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    if (error) return { ok: false, message: "সেভ হয়নি। আবার চেষ্টা করুন।" };
    revalidateMoney();
    return { ok: true, message: "বেতন নিজে থেকে যোগ হওয়া বন্ধ হয়েছে।" };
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
      ...(alreadyIn ? { salary_last_month: month } : {}),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, message: "সেভ হয়নি। আবার চেষ্টা করুন।" };

  const { added } = await addSalaryIfDue(supabase, user.id);
  revalidateMoney();

  if (added) return { ok: true, message: `সেভ হয়েছে। এ মাসের বেতন ${taka(added)} যোগ করা হলো।` };
  if (alreadyIn) {
    return { ok: true, message: "সেভ হয়েছে। এ মাসের বেতন আগেই আছে, পরের মাস থেকে নিজে থেকে যোগ হবে।" };
  }
  if (today < salaryDate(month, day)) {
    return { ok: true, message: `সেভ হয়েছে। প্রতি মাসের ${bn(day)} তারিখে বেতন নিজে থেকে যোগ হবে।` };
  }
  return { ok: true, message: "সেভ হয়েছে।" };
}
