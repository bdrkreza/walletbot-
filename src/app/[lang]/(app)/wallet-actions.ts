"use server";

import { revalidatePath } from "next/cache";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { isWallet } from "@/lib/wallets";
import type { ActionResult } from "./entry-actions";

export interface WalletBalanceInput {
  wallet: string;
  /** What the wallet holds right now; null stops tracking it. */
  amount: number | null;
  /** Warn when it drops below this; null for no warning. */
  low?: number | null;
  /** True when the amount was changed: only then does counting start again from now. */
  changed?: boolean;
}

/** Sets what wallets hold now; entries and transfers saved from now on move these amounts. */
export async function setWalletBalances(input: WalletBalanceInput[]): Promise<ActionResult> {
  const t = await actionT();
  const failed = { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  const set: { wallet: string; amount: number; set_at: string; low_at: number | null }[] = [];
  const lowOnly: { wallet: string; low_at: number | null }[] = [];
  const clear: string[] = [];
  const now = new Date().toISOString();
  for (const item of input.slice(0, 10)) {
    if (!isWallet(item.wallet)) return failed;
    if (item.amount === null) {
      clear.push(item.wallet);
      continue;
    }
    const amount = Number(item.amount);
    if (!Number.isFinite(amount) || Math.abs(amount) >= 1e11) {
      return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
    }
    const low = item.low === null || item.low === undefined ? null : Number(item.low);
    if (low !== null && (!Number.isFinite(low) || low < 0 || low >= 1e11)) {
      return { ok: false, message: t("সতর্কতার অঙ্কটি ঠিক নয়।", "Enter a valid warning amount.") };
    }
    // Same amount as now: keep counting from when it was set, only the warning changes.
    if (item.changed === false) lowOnly.push({ wallet: item.wallet, low_at: low });
    else set.push({ wallet: item.wallet, amount: Math.round(amount * 100) / 100, set_at: now, low_at: low });
  }

  const supabase = await createClient();
  if (set.length) {
    const { error } = await supabase.from("wallet_balances").upsert(set, { onConflict: "user_id,wallet" });
    if (error) {
      if (missingTable(error)) {
        return { ok: false, message: t("ডাটাবেস আপডেট বাকি (wallet_balances migration)।", "The database needs an update (wallet_balances migration).") };
      }
      return failed;
    }
  }
  for (const row of lowOnly) {
    const { error } = await supabase.from("wallet_balances").update({ low_at: row.low_at }).eq("wallet", row.wallet);
    if (error) return failed;
  }
  if (clear.length) {
    const { error } = await supabase.from("wallet_balances").delete().in("wallet", clear);
    if (error && !missingTable(error)) return failed;
  }
  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t("ওয়ালেটের ব্যালেন্স সেভ হয়েছে", "Wallet balances saved") };
}
