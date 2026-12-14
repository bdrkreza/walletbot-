"use server";

import { revalidatePath } from "next/cache";
import { budgetWarnings } from "@/lib/budget-alert";
import { getCatalog } from "@/lib/custom-categories";
import { bn, isDate, todayDhaka } from "@/lib/format";
import { actionLang, actionT } from "@/lib/i18n-action";
import { lowBalanceWarnings } from "@/lib/low-balance";
import { missingColumn, writeTx } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { isWallet } from "@/lib/wallets";
import type { ActionResult } from "../entry-actions";

export interface SplitInput {
  title: string;
  total: number;
  date: string;
  category: string;
  sub: string | null;
  wallet: string;
  /** The user's own part; 0 when they paid for others only. */
  mine: number;
  /** Everyone else's part, each owed back to the user. */
  people: { name: string; amount: number }[];
}

const cents = (n: number) => Math.round(n * 100);

/**
 * A bill the user paid for a group: their own part is an expense, and each other person's
 * part is money they owe back (a "lent" due), so it shows on the dues page until settled.
 */
export async function splitBill(input: SplitInput): Promise<ActionResult> {
  const t = await actionT();
  const total = Number(input.total);
  if (!Number.isFinite(total) || total < 0.005 || total >= 1e9) return { ok: false, message: t("মোট বিলের অঙ্ক দিন।", "Enter the bill total.") };
  if (!isDate(input.date)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  // A bill already paid: not a day still to come (the form offers up to today, and so does this).
  if (input.date > todayDhaka()) return { ok: false, message: t("আজকের পরের তারিখ দেওয়া যায় না।", "The date can't be after today.") };
  const people = (input.people ?? [])
    .map((p) => ({ name: String(p.name ?? "").trim().replace(/\s+/g, " ").slice(0, 60), amount: Number(p.amount) }))
    .filter((p) => p.name);
  if (people.length === 0) return { ok: false, message: t("অন্তত একজনের নাম দিন।", "Add at least one person.") };
  // "Rahim" and "rahim " are one person: two dues for them would be counted twice.
  const keys = people.map((p) => p.name.toLowerCase().replace(/\s+/g, " "));
  if (new Set(keys).size !== keys.length) return { ok: false, message: t("একই নাম দুবার দেওয়া হয়েছে।", "The same name is in twice.") };
  if (people.length > 30) return { ok: false, message: t("৩০ জনের বেশি নয়।", "At most 30 people.") };
  if (people.some((p) => !Number.isFinite(p.amount) || p.amount < 0.005 || p.amount >= 1e9)) return { ok: false, message: t("প্রত্যেকের ভাগের অঙ্ক দিন।", "Enter each person's part.") };
  const mine = Number(input.mine) || 0;
  if (mine < 0) return { ok: false, message: t("আপনার ভাগ ঠিক নয়।", "Your part isn't right.") };
  if (cents(mine) + people.reduce((s, p) => s + cents(p.amount), 0) !== cents(total)) {
    return { ok: false, message: t("ভাগগুলোর যোগফল মোট বিলের সমান হতে হবে।", "The parts must add up to the total.") };
  }
  const title = String(input.title ?? "").trim().slice(0, 60);
  const label = title || t("বিল", "Bill");
  const supabase = await createClient();

  const wallet = isWallet(input.wallet) ? input.wallet : "cash";
  // The whole bill left the wallet: the user's part as an expense, each friend's part as a due
  // lent from that wallet, which comes back into a wallet when it is settled.
  const debtRows = (withWallet: boolean) =>
    people.map((p) => ({
      person: p.name,
      direction: "lent",
      amount: p.amount,
      note: t(`${label}: ভাগ`, `${label}: share`).slice(0, 100),
      occurred_on: input.date,
      ...(withWallet ? { wallet } : {}),
    }));
  // Debts first: if they fail nothing is saved; if the expense then fails, they are taken back.
  let { data: debts, error: debtError } = await supabase.from("debts").insert(debtRows(true)).select("id");
  // The debt wallet migration has not run yet: save the dues without it.
  if (missingColumn(debtError, "wallet")) ({ data: debts, error: debtError } = await supabase.from("debts").insert(debtRows(false)).select("id"));
  if (debtError) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };

  // Filed under this when there is an expense part; also what the budget warning looks at.
  let category: string | null = null;
  if (mine > 0) {
    const catalog = await getCatalog();
    category = catalog.names("expense").includes(input.category) ? input.category : "অন্যান্য";
    const undo = () => supabase.from("debts").delete().in("id", (debts ?? []).map((d) => d.id));
    const { data: cat, error: catError } = await supabase
      .from("categories")
      .upsert({ name: category, kind: "expense", color: catalog.colorFor(category) }, { onConflict: "user_id,name" })
      .select("id")
      .single();
    if (catError) {
      await undo();
      return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
    }
    const { error } = await writeTx(
      {
        category_id: cat.id,
        kind: "expense",
        amount: mine,
        note: t(`${label} (আমার ভাগ)`, `${label} (my share)`).slice(0, 100),
        source: "text",
        occurred_on: input.date,
        wallet,
        subcategory: catalog.validSub(category, input.sub),
      },
      (v) => supabase.from("transactions").insert(v),
    );
    if (error) {
      await undo();
      return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
    }
  }
  revalidatePath("/[lang]", "layout");

  // The whole bill left the wallet: the same warnings as for any expense (a budget nearly used,
  // a wallet now under its low amount). A failure here never undoes the split.
  const lang = await actionLang();
  const [budget, low] = await Promise.all([
    category ? budgetWarnings(supabase, [{ category, date: input.date }], lang).catch(() => []) : Promise.resolve([]),
    lowBalanceWarnings(supabase, [wallet], lang).catch(() => []),
  ]);
  const warning = [budget[0], ...low].filter(Boolean).join(" · ") || undefined;

  return {
    ok: true,
    message: t(`বিল ভাগ হয়েছে: ${bn(people.length)} জনের কাছে পাওনা যোগ হয়েছে`, `Bill split: ${people.length} ${people.length === 1 ? "person owes" : "people owe"} you`),
    warning,
  };
}
