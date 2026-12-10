import type { SupabaseClient } from "@supabase/supabase-js";
import { shiftMonth } from "./format";
import { missingTable } from "./queries";
import { salaryDate } from "./salary";
import { isWallet, type WalletId } from "./wallets";

/** A loan or purchase paid back in monthly installments (কিস্তি). */
export interface Installment {
  id: string;
  name: string;
  monthly: number;
  months: number;
  paidCount: number;
  paidAmount: number;
  /** 'YYYY-MM' of the first installment. */
  startMonth: string;
  day: number;
  category: string;
  sub: string | null;
  wallet: WalletId;
}

const COLS = "id, name, monthly, months, paid_count, paid_amount, start_month, day, category, subcategory, wallet";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const toInstallment = (r: any): Installment => ({
  id: r.id as string,
  name: r.name as string,
  monthly: Number(r.monthly),
  months: Number(r.months),
  paidCount: Number(r.paid_count),
  paidAmount: Number(r.paid_amount),
  startMonth: r.start_month as string,
  day: Number(r.day),
  category: r.category as string,
  sub: (r.subcategory as string | null) ?? null,
  wallet: isWallet(r.wallet) ? r.wallet : "cash",
});

export async function getInstallments(supabase: SupabaseClient): Promise<{ items: Installment[]; missing: boolean }> {
  const { data, error } = await supabase.from("installments").select(COLS).order("created_at");
  if (error) {
    if (missingTable(error)) return { items: [], missing: true };
    throw new Error(error.message);
  }
  return { items: (data ?? []).map(toInstallment), missing: false };
}

export const isFinished = (x: Installment) => x.paidCount >= x.months;

/** The date the next unpaid installment is due, or null when all are paid. */
export function nextDue(x: Installment): string | null {
  if (isFinished(x)) return null;
  return salaryDate(shiftMonth(x.startMonth, x.paidCount), x.day);
}

/** What is still to be paid, at the monthly amount. */
export const remaining = (x: Installment) => Math.max(0, x.months - x.paidCount) * x.monthly;

