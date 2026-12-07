import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "./categories";
import type { TxRow } from "./queries";

export interface CategoryStat {
  name: string;
  kind: "expense" | "income";
  total: number;
  count: number;
  /** Share of the kind's total this month, 0–100. */
  share: number;
  lastMonth: number;
  budget: number | null;
}

export const catOf = (r: TxRow) => r.category?.name ?? (r.kind === "income" ? "অন্যান্য আয়" : "অন্যান্য");

/**
 * Every category of the kind, with this month's total, busiest first; categories with
 * nothing this month come last, in their usual order.
 */
export function categoryStats(
  rows: TxRow[],
  kind: "expense" | "income",
  lastRows: TxRow[] = [],
  budgets: Record<string, number> = {},
): CategoryStat[] {
  const sum = (list: TxRow[]) => {
    const out = new Map<string, { total: number; count: number }>();
    for (const r of list) {
      if (r.kind !== kind) continue;
      const cur = out.get(catOf(r)) ?? { total: 0, count: 0 };
      cur.total += r.amount;
      cur.count += 1;
      out.set(catOf(r), cur);
    }
    return out;
  };
  const now = sum(rows);
  const last = sum(lastRows);
  const all = [...now.values()].reduce((a, b) => a + b.total, 0);
  const names: string[] = [...(kind === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES)];
  for (const n of now.keys()) if (!names.includes(n)) names.push(n);

  return names
    .map((name): CategoryStat => {
      const s = now.get(name);
      return {
        name,
        kind,
        total: s?.total ?? 0,
        count: s?.count ?? 0,
        share: all > 0 && s ? (s.total / all) * 100 : 0,
        lastMonth: last.get(name)?.total ?? 0,
        budget: kind === "expense" ? (budgets[name] ?? null) : null,
      };
    })
    .sort((a, b) => b.total - a.total || names.indexOf(a.name) - names.indexOf(b.name));
}

/** Percent change from last month, or null when there is nothing to compare. */
export function change(now: number, last: number): number | null {
  if (last <= 0) return null;
  return ((now - last) / last) * 100;
}
