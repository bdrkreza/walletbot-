import { monthEnd } from "./format";

/**
 * How much can still be spent today without breaking the month's budget: what is left of the
 * budget as of this morning, shared evenly over the days that remain (today included), less
 * what today has already cost. A heavy day lowers tomorrow's figure; a light one raises it.
 */
export interface SafeSpend {
  /** Today's share of what was left this morning (0 when the budget is already gone). */
  daily: number;
  /** What of that share is still unspent; negative once today has gone past it. */
  left: number;
}

export function safeSpend(budget: number, spentMonth: number, spentToday: number, today: string): SafeSpend {
  const daysLeft = Number(monthEnd(today.slice(0, 7)).slice(8)) - Number(today.slice(8)) + 1;
  const daily = Math.max(0, Math.floor((budget - (spentMonth - spentToday)) / Math.max(1, daysLeft)));
  return { daily, left: daily - spentToday };
}
