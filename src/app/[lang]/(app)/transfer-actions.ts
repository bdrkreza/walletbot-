"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCatalog } from "@/lib/custom-categories";
import { isDate } from "@/lib/format";
import { actionLang, actionT } from "@/lib/i18n-action";
import { lowBalanceWarnings } from "@/lib/low-balance";
import { missingTable, writeTx } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { isWallet } from "@/lib/wallets";
import { conflictWith } from "@/lib/offline-conflict";
import type { ActionResult } from "./entry-actions";

export interface TransferInput {
  from: string;
  to: string;
  amount: number;
  /** A charge paid for the move (e.g. bKash cash-out charge); 0 for none. */
  fee: number;
  date: string;
  note: string;
  /** An id made on the phone for the new transfer: a second send of it saves nothing new. */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * The app's category a transfer charge is filed under: a bank's charge, or a mobile wallet's
 * cash-out charge. Charges saved before this category existed stay under "অন্যান্য".
 */
const FEE_CATEGORY = "ট্যাক্স ও চার্জ";

const refreshAll = () => revalidatePath("/[lang]", "layout");

/**
 * The charge's own row id, made from the transfer's: a second send of the same transfer (its first
 * answer lost after the charge was saved) finds the charge there instead of saving it twice.
 */
function feeIdFor(clientId: string) {
  const h = createHash("sha256").update(`${clientId}:fee`).digest("hex");
  // Shaped as a version 4 UUID, so the column takes it.
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Moves money from one wallet to another; a charge is saved as an expense from the sending wallet. */
export async function saveTransfer(input: TransferInput): Promise<ActionResult> {
  const t = await actionT();
  const amount = Number(input.amount);
  const fee = Number(input.fee || 0);
  if (!Number.isFinite(amount) || amount < 0.005 || amount >= 1e9) {
    return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  }
  if (!Number.isFinite(fee) || fee < 0 || fee >= 1e9) {
    return { ok: false, message: t("চার্জের অঙ্কটি ঠিক নয়।", "Enter a valid charge.") };
  }
  if (!isWallet(input.from) || !isWallet(input.to)) return { ok: false, message: t("ওয়ালেট বেছে নিন।", "Choose the wallets.") };
  if (input.from === input.to) {
    return { ok: false, message: t("একই ওয়ালেটে ট্রান্সফার হয় না।", "Choose two different wallets.") };
  }
  if (!isDate(input.date)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  const note = String(input.note ?? "").trim().slice(0, 100) || null;
  const failed: ActionResult = { ok: false, retry: true, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };

  const supabase = await createClient();
  const clientId = typeof input.clientId === "string" && UUID.test(input.clientId) ? input.clientId : null;
  const saved = { ok: true, message: t("ট্রান্সফার সংরক্ষিত হয়েছে", "Transfer saved") };

  // Sent before (a retry, or another tab): it is there already, charge and all.
  if (clientId) {
    const { data: known } = await supabase.from("transfers").select("id").eq("id", clientId).maybeSingle();
    if (known) return saved;
  }

  // The charge first, so the transfer can point at it.
  let feeTxId: string | null = null;
  if (fee > 0) {
    const catalog = await getCatalog();
    const { data: cat, error: catError } = await supabase
      .from("categories")
      .upsert({ name: FEE_CATEGORY, kind: "expense", color: catalog.colorFor(FEE_CATEGORY) }, { onConflict: "user_id,name" })
      .select("id")
      .single();
    if (catError) return failed;
    const { data: tx, error } = await writeTx(
      {
        ...(clientId ? { id: feeIdFor(clientId) } : {}),
        category_id: cat.id,
        kind: "expense",
        amount: fee,
        note: t("ট্রান্সফার চার্জ", "Transfer charge"),
        source: "text",
        occurred_on: input.date,
        wallet: input.from,
        subcategory: catalog.validSub(FEE_CATEGORY, input.from === "bank" ? "bank-charge" : "cashout"),
      },
      (v) => supabase.from("transactions").insert(v).select("id").single(),
    );
    // Saved by an earlier send of this transfer that never finished: that charge is this one.
    if (error?.code === "23505" && clientId) feeTxId = feeIdFor(clientId);
    else if (error || !tx) return failed;
    else feeTxId = tx.id as string;
  }

  const { error } = await supabase.from("transfers").insert({
    ...(clientId ? { id: clientId } : {}),
    from_wallet: input.from,
    to_wallet: input.to,
    amount,
    fee,
    fee_tx_id: feeTxId,
    note,
    occurred_on: input.date,
  });
  if (error) {
    // Saved meanwhile by another send of the same transfer, its charge being this very row: kept.
    if (error.code === "23505" && clientId) return saved;
    if (feeTxId) await supabase.from("transactions").delete().eq("id", feeTxId);
    if (missingTable(error)) {
      return { ok: false, message: t("ট্রান্সফার এখনো চালু হয়নি (ডাটাবেস আপডেট দরকার)।", "Transfers aren't set up yet (the database needs updating).") };
    }
    return failed;
  }
  refreshAll();
  const low = await lowBalanceWarnings(supabase, [input.from], await actionLang()).catch(() => []);
  return { ok: true, message: t("ট্রান্সফার সংরক্ষিত হয়েছে", "Transfer saved"), warning: low[0] };
}

/**
 * Deletes a transfer and the charge saved with it. `base`, for a delete made offline: when the
 * transfer had last changed as the phone saw it; it is deleted only if it still has, and already
 * gone counts as done.
 */
export async function deleteTransfer(id: string, base?: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("ট্রান্সফারটি পাওয়া যায়নি।", "Transfer not found.") };
  const supabase = await createClient();
  const seen = typeof base === "string" && base.length <= 40 && !Number.isNaN(Date.parse(base)) ? base : null;
  const q = supabase.from("transfers").delete().eq("id", id);
  const { data, error } = await (seen ? q.eq("updated_at", seen) : q).select("fee_tx_id").maybeSingle();
  if (error) return { ok: false, retry: true, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  if (seen && !data) {
    const res = await conflictWith(supabase, id, t, "transfers");
    if (!res.conflict) return { ok: true, message: t("ট্রান্সফার মুছে ফেলা হয়েছে", "Transfer deleted") };
    return res;
  }
  if (data?.fee_tx_id) await supabase.from("transactions").delete().eq("id", data.fee_tx_id);
  refreshAll();
  return { ok: true, message: t("ট্রান্সফার মুছে ফেলা হয়েছে", "Transfer deleted") };
}
