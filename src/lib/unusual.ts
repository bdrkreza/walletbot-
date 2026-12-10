import { catOf } from "./category-stats";
import type { TxRow } from "./queries";

export interface Unusual {
  category: string;
  /** Spent in this category in the last 7 days, today included. */
  week: number;
  /** Its usual week: the average of the 8 weeks before. */
  usual: number;
}

/** Days of history the check needs: this week and the 8 before it. */
export const UNUSUAL_DAYS = 63;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Categories whose spending this week is at least twice their usual week and at least ৳500 over
 * it. A category with no spending in the 8 weeks before has no usual week, so it is never flagged.
 * Biggest jump first, at most three.
 */
export function unusualSpending(rows: TxRow[], today: string): Unusual[] {
  const weekStart = addDays(today, -6);
  const histStart = addDays(today, -(UNUSUAL_DAYS - 1));
  const week = new Map<string, number>();
  const hist = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== "expense" || r.occurred_on > today || r.occurred_on < histStart) continue;
    const into = r.occurred_on >= weekStart ? week : hist;
    into.set(catOf(r), (into.get(catOf(r)) ?? 0) + r.amount);
  }
  const out: Unusual[] = [];
  for (const [category, spent] of week) {
    const usual = (hist.get(category) ?? 0) / 8;
    if (usual > 0 && spent >= usual * 2 && spent - usual >= 500) out.push({ category, week: spent, usual: Math.round(usual) });
  }
  return out.sort((a, b) => b.week / b.usual - a.week / a.usual).slice(0, 3);
}
