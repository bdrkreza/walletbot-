"use server";

import { revalidatePath } from "next/cache";
import { getCatalog } from "@/lib/custom-categories";
import { isDate } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { toInstallment } from "@/lib/installments";
import { missingTable, writeTx } from "@/lib/queries";
import { rowId, sentBefore } from "@/lib/client-id";
import { createClient } from "@/lib/supabase/server";
import { isWallet } from "@/lib/wallets";
import type { ActionResult } from "../entry-actions";

export interface InstallmentInput {
  id?: string;
  name: string;
  monthly: number;
  months: number;
  /** Installments already paid before it was added here. */
  paidCount: number;
  startMonth: string;
  day: number;
  category: string;
  sub: string | null;
  wallet: string;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Paying adds an expense, so every page's money changes. */
const refreshAll = () => revalidatePath("/[lang]", "layout");

export async function saveInstallment(input: InstallmentInput): Promise<ActionResult> {
  const t = await actionT();
  const name = String(input.name ?? "").trim().slice(0, 40);
  if (!name) return { ok: false, message: t("কিস্তির নাম দিন।", "Name the installment.") };
  const monthly = Number(input.monthly);
  if (!Number.isFinite(monthly) || monthly <= 0 || monthly >= 1e9) return { ok: false, message: t("মাসিক কিস্তির অঙ্কটি ঠিক নয়।", "Enter a valid monthly amount.") };
  const months = Math.trunc(Number(input.months));
  if (!(months >= 1 && months <= 600)) return { ok: false, message: t("কয় মাসের কিস্তি, ঠিক করে দিন।", "Enter how many months.") };
  const paidCount = Math.trunc(Number(input.paidCount) || 0);
  if (!(paidCount >= 0 && paidCount <= months)) return { ok: false, message: t("দেওয়া কিস্তির সংখ্যা ঠিক নয়।", "The number already paid isn't right.") };
  if (!MONTH.test(input.startMonth)) return { ok: false, message: t("শুরুর মাস দিন।", "Choose the first month.") };
  const day = Math.trunc(Number(input.day));
  if (!(day >= 1 && day <= 31)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Choose a day of the month.") };
  const catalog = await getCatalog();
  const category = catalog.names("expense").includes(input.category) ? input.category : "অন্যান্য";
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("কিস্তিটি পাওয়া যায়নি।", "Installment not found.") };

  const row = {
    name,
    monthly,
    months,
    start_month: input.startMonth,
    day,
    category,
    subcategory: catalog.validSub(category, input.sub),
    wallet: isWallet(input.wallet) ? input.wallet : "cash",
  };
  const supabase = await createClient();
  let error;
  if (input.id) {
    // Changing the count by hand moves the paid amount by whole installments.
    const { data: old } = await supabase.from("installments").select("paid_count, paid_amount").eq("id", input.id).maybeSingle();
    if (!old) return { ok: false, message: t("কিস্তিটি পাওয়া যায়নি।", "Installment not found.") };
    const paid_amount = Math.max(0, Number(old.paid_amount) + (paidCount - Number(old.paid_count)) * monthly);
    ({ error } = await supabase.from("installments").update({ ...row, paid_count: paidCount, paid_amount }).eq("id", input.id));
  } else {
    ({ error } = await supabase.from("installments").insert({ ...row, ...rowId(input.clientId), paid_count: paidCount, paid_amount: paidCount * monthly }));
    if (sentBefore(error ?? null, input.clientId)) error = null;
  }
  if (error) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refreshAll();
  return { ok: true, message: input.id ? t("কিস্তি আপডেট হয়েছে", "Installment updated") : t("নতুন কিস্তি যোগ হয়েছে", "Installment added") };
}

/**
 * Pays the next installment: counts it and adds it as an expense on that date. `seen`, for one
 * kept offline: how many were paid as the phone saw it; paid only if still that many, so a second
 * send of it pays nothing more.
 */
export async function payInstallment(id: string, amount: number, date: string, seen?: number): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("কিস্তিটি পাওয়া যায়নি।", "Installment not found.") };
  if (!Number.isFinite(amount) || amount < 0.005 || amount >= 1e9) return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  if (!isDate(date)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  const supabase = await createClient();
  const { data, error: readError } = await supabase.from("installments").select("*").eq("id", id).maybeSingle();
  if (readError || !data) return { ok: false, message: t("কিস্তিটি পাওয়া যায়নি।", "Installment not found.") };
  const x = toInstallment(data);
  if (x.paidCount >= x.months) return { ok: false, message: t("সব কিস্তি দেওয়া হয়ে গেছে।", "All installments are paid.") };
  if (seen !== undefined && seen !== x.paidCount) {
    return { ok: false, conflict: true, message: t("এর মধ্যে অন্য কোথাও বদলানো হয়েছে, তাই এই বদল রাখা হয়নি", "It was changed elsewhere meanwhile, so this change was not kept") };
  }

  // Claimed only if nobody paid it meanwhile (another tab), so one tap counts once.
  const n = x.paidCount + 1;
  const paid_amount = Math.round((x.paidAmount + amount) * 100) / 100;
  const { data: claimed, error: claimError } = await supabase
    .from("installments")
    .update({ paid_count: n, paid_amount })
    .eq("id", id)
    .eq("paid_count", x.paidCount)
    .select("id");
  if (claimError || !claimed?.length) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  const undo = () => supabase.from("installments").update({ paid_count: x.paidCount, paid_amount: x.paidAmount }).eq("id", id);

  const catalog = await getCatalog();
  const { data: cat, error: catError } = await supabase
    .from("categories")
    .upsert({ name: x.category, kind: "expense", color: catalog.colorFor(x.category) }, { onConflict: "user_id,name" })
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
      amount,
      note: `${x.name} ${t("কিস্তি", "installment")} ${n}/${x.months}`.slice(0, 100),
      source: "text",
      occurred_on: date,
      wallet: x.wallet,
      subcategory: catalog.validSub(x.category, x.sub),
    },
    (v) => supabase.from("transactions").insert(v),
  );
  if (error) {
    await undo();
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refreshAll();
  if (n === x.months) return { ok: true, message: t("শেষ কিস্তি দেওয়া হলো! ঋণমুক্ত 🎉", "Last installment paid! All done 🎉") };
  return { ok: true, message: t(`কিস্তি ${n}/${x.months} খরচে যোগ হয়েছে`, `Installment ${n}/${x.months} added as an expense`) };
}

export async function deleteInstallment(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("কিস্তিটি পাওয়া যায়নি।", "Installment not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("installments").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refreshAll();
  return { ok: true, message: t("কিস্তি মুছে ফেলা হয়েছে (দেওয়া কিস্তির খরচ থাকবে)", "Installment deleted (paid ones stay as expenses)") };
}
