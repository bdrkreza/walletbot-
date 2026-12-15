import type { WalletId } from "./wallets";

/**
 * What taking cash out of a mobile wallet usually costs in Bangladesh, in percent of the amount:
 * bKash at an agent, Nagad from its app. These are the ordinary published rates; a favourite
 * agent, an ATM or an offer can make it less, so it is only ever a suggestion to tap, never
 * filled in unasked.
 */
const CASH_OUT_PERCENT: Partial<Record<WalletId, number>> = { bkash: 1.85, nagad: 1.25 };

/** The usual charge for moving `amount` from one wallet to another, or null when there is none to suggest. */
export function usualCharge(from: WalletId, to: WalletId, amount: number): { charge: number; percent: number } | null {
  const percent = to === "cash" ? CASH_OUT_PERCENT[from] : undefined;
  if (!percent || !Number.isFinite(amount) || amount <= 0) return null;
  return { charge: Math.round(amount * percent) / 100, percent };
}
