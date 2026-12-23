"use server";

import { revalidatePath } from "next/cache";
import { getCatalog } from "@/lib/custom-categories";
import { todayDhaka } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { addRecurringIfDue } from "@/lib/recurring";
import { resumeFrom, salaryDate } from "@/lib/salary";
import { rowId, sentBefore } from "@/lib/client-id";
import { createClient } from "@/lib/supabase/server";
import { isWallet } from "@/lib/wallets";
import type { ActionResult } from "../entry-actions";

export interface RecurringInput {
  /** Set to edit an existing one. */
  id?: string;
  kind: "expense" | "income";
  amount: number;
  category: string;
  sub: string | null;
  wallet: string;
  note: string;
  day: number;
  /** When the day has already passed this month, add this month's entry now too. */
  addNow: boolean;
  /**
   * This month's was already written down by hand (one found by lib/repeats): start next month,
   * even if its day is still to come, so it isn't added twice.
   */
  paidThisMonth?: boolean;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refreshAll = () => revalidatePath("/[lang]", "layout");

export async function saveRecurring(input: RecurringInput): Promise<ActionResult> {
  const t = await actionT();
  const kind = input.kind === "income" ? "income" : "expense";
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount < 0.005 || amount >= 1e9) {
    return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  }
  const day = Math.trunc(Number(input.day));
  if (!(day >= 1 && day <= 31)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Choose a day of the month.") };
  const catalog = await getCatalog();
  const category = String(input.category ?? "");
  if (!catalog.names(kind).includes(category)) return { ok: false, message: t("খাত নির্বাচন করুন।", "Choose a category.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };

  const row = {
    kind,
    amount,
    category,
    subcategory: catalog.validSub(category, input.sub),
    wallet: isWallet(input.wallet) ? input.wallet : "cash",
    note: String(input.note ?? "").trim().slice(0, 100) || null,
    day,
  };

  const supabase = await createClient();
  // A new one starts with this month: added now if asked, otherwise from next month.
  const today = todayDhaka();
  const month = today.slice(0, 7);
  const passed = today >= salaryDate(month, day);

  const { error } = input.id
    ? await supabase.from("recurring").update(row).eq("id", input.id)
    : await supabase.from("recurring").insert({ ...row, ...rowId(input.clientId), last_month: (passed && !input.addNow) || input.paidThisMonth === true ? month : null });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) {
      return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    }
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }

  const added = !input.id && passed && input.addNow ? await addRecurringIfDue(supabase) : { count: 0 };
  refreshAll();
  if (added.count > 0) return { ok: true, message: t("সেভ হয়েছে, এ মাসেরটাও যোগ হয়েছে", "Saved, and this month's entry was added") };
  return { ok: true, message: input.id ? t("আপডেট হয়েছে", "Updated") : t("নিয়মিত হিসাব সেভ হয়েছে", "Repeating entry saved") };
}

export async function setRecurringActive(id: string, active: boolean): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  let values: Record<string, unknown> = { active };
  if (active) {
    // Turned back on: the months it was paused are skipped, not all added at once.
    const { data: row } = await supabase.from("recurring").select("last_month, active").eq("id", id).maybeSingle();
    if (row && !row.active) values = { active, last_month: resumeFrom(row.last_month as string | null) };
  }
  const { error } = await supabase.from("recurring").update(values).eq("id", id);
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  revalidatePath("/[lang]/recurring", "page");
  return { ok: true, message: active ? t("আবার চালু হয়েছে", "Turned on") : t("বন্ধ করা হয়েছে", "Paused") };
}

export async function deleteRecurring(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("recurring").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  revalidatePath("/[lang]/recurring", "page");
  return { ok: true, message: t("মুছে ফেলা হয়েছে (আগের হিসাবগুলো থাকবে)", "Deleted (entries already added stay)") };
}
