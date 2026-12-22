"use server";

import { revalidatePath } from "next/cache";
import { rowId, sentBefore } from "@/lib/client-id";
import { isDate } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { inTaka, isCurrency, REMITTANCE_CATEGORY, remitNote } from "@/lib/remittance";
import { createClient } from "@/lib/supabase/server";
import { isWallet } from "@/lib/wallets";
import { deleteTx, saveEntry, type ActionResult } from "../entry-actions";

export interface RemittanceInput {
  id?: string;
  sender: string;
  currency: string;
  fx: number;
  rate: number;
  /** As a share: 0.025 for 2.5%. */
  incentive: number;
  date: string;
  wallet: string;
  /** A new one's income entry: its id, made on the phone, so a second send writes it once. */
  tx?: string;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]", "layout");

/**
 * A remittance received, or changed: kept with its currency and rate, and written as an income
 * entry in taka (রেমিট্যান্স), which follows it when it is changed.
 */
export async function saveRemittance(input: RemittanceInput): Promise<ActionResult> {
  const t = await actionT();
  const sender = String(input.sender ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!isCurrency(input.currency)) return { ok: false, message: t("মুদ্রা বেছে নিন।", "Pick a currency.") };
  const fx = Number(input.fx);
  if (!Number.isFinite(fx) || fx <= 0 || fx >= 1e10) return { ok: false, message: t("কত এসেছে, লিখুন।", "Enter the amount received.") };
  const rate = Number(input.rate);
  if (!Number.isFinite(rate) || rate <= 0 || rate >= 100_000) return { ok: false, message: t("রেট ঠিক নয়।", "Enter a valid rate.") };
  const incentive = Number(input.incentive);
  if (!Number.isFinite(incentive) || incentive < 0 || incentive > 0.2) return { ok: false, message: t("প্রণোদনার হার ঠিক নয়।", "Enter a valid incentive.") };
  if (!isDate(input.date)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  const wallet = isWallet(input.wallet) ? input.wallet : "bank";
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };
  const { total } = inTaka(fx, rate, incentive);
  if (total < 0.01 || total >= 1e9) return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };

  const supabase = await createClient();
  const row = { sender, currency: input.currency, fx_amount: fx, rate, incentive, received_on: input.date, wallet };
  const entry = { mode: "income" as const, amount: total, date: input.date, note: remitNote({ sender, currency: input.currency, fx, rate, incentive }, t), category: REMITTANCE_CATEGORY, sub: "abroad", wallet };

  if (input.id) {
    const { data: old, error: readError } = await supabase.from("remittances").select("tx").eq("id", input.id).maybeSingle();
    if (readError || !old) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };
    const { error } = await supabase.from("remittances").update(row).eq("id", input.id);
    if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
    // Its entry follows; one deleted on its own meanwhile stays deleted.
    if (old.tx) await saveEntry({ ...entry, id: old.tx as string });
    refresh();
    return { ok: true, message: t("আপডেট হয়েছে", "Updated") };
  }

  const tx = typeof input.tx === "string" && UUID.test(input.tx) ? input.tx : crypto.randomUUID();
  const { error } = await supabase.from("remittances").insert({ ...row, tx, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  // The income entry, under the id made for it: sent again, it is written once.
  const saved = await saveEntry({ ...entry, clientId: tx });
  if (!saved.ok) return { ...saved, retry: true };
  refresh();
  return { ok: true, message: t("রেমিট্যান্স যোগ হলো", "Remittance added"), warning: saved.warning };
}

/** A remittance deleted, and the income entry written for it. */
export async function deleteRemittance(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { data: old } = await supabase.from("remittances").select("tx").eq("id", id).maybeSingle();
  const { error } = await supabase.from("remittances").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  if (old?.tx) await deleteTx(old.tx as string);
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}
