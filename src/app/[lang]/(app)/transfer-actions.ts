"use server";

import { revalidatePath } from "next/cache";
import { getCatalog } from "@/lib/custom-categories";
import { isDate } from "@/lib/format";
import { actionLang, actionT } from "@/lib/i18n-action";
import { lowBalanceWarnings } from "@/lib/low-balance";
import { missingTable, writeTx } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { isWallet } from "@/lib/wallets";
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
/** The app's category a transfer charge is filed under, with its "fee" type. */
const FEE_CATEGORY = "অন্যান্য";

const refreshAll = () => revalidatePath("/[lang]", "layout");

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
  const failed = { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };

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
        category_id: cat.id,
        kind: "expense",
        amount: fee,
        note: t("ট্রান্সফার চার্জ", "Transfer charge"),
        source: "text",
        occurred_on: input.date,
        wallet: input.from,
        subcategory: catalog.validSub(FEE_CATEGORY, "fee"),
      },
      (v) => supabase.from("transactions").insert(v).select("id").single(),
    );
    if (error || !tx) return failed;
    feeTxId = tx.id as string;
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
    if (feeTxId) await supabase.from("transactions").delete().eq("id", feeTxId);
    // Saved meanwhile by another send of the same transfer: this one's charge is gone again.
    if (error.code === "23505" && clientId) return saved;
    if (missingTable(error)) {
      return { ok: false, message: t("ট্রান্সফার এখনো চালু হয়নি (ডাটাবেস আপডেট দরকার)।", "Transfers aren't set up yet (the database needs updating).") };
    }
    return failed;
  }
  refreshAll();
  const low = await lowBalanceWarnings(supabase, [input.from], await actionLang()).catch(() => []);
  return { ok: true, message: t("ট্রান্সফার সংরক্ষিত হয়েছে", "Transfer saved"), warning: low[0] };
}

/** Deletes a transfer and the charge saved with it. */
export async function deleteTransfer(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("ট্রান্সফারটি পাওয়া যায়নি।", "Transfer not found.") };
  const supabase = await createClient();
  const { data, error } = await supabase.from("transfers").delete().eq("id", id).select("fee_tx_id").maybeSingle();
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  if (data?.fee_tx_id) await supabase.from("transactions").delete().eq("id", data.fee_tx_id);
  refreshAll();
  return { ok: true, message: t("ট্রান্সফার মুছে ফেলা হয়েছে", "Transfer deleted") };
}
