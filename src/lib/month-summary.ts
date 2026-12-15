/**
 * A finished month in a few figures: what came in, what went out, where most of it went, and
 * what went out the month before, to say whether spending rose or fell. Shown on Home in the
 * first days of a new month, and sent as a push on a month's last night.
 */
export interface MonthSummary {
  /** YYYY-MM. */
  month: string;
  income: number;
  expense: number;
  /** The category most was spent on, if anything was spent. */
  top: { category: string; amount: number } | null;
  /** What was spent the month before; 0 when nothing is known of it. */
  expenseBefore: number;
}

/** Days into a new month that Home still shows the month just ended. */
export const SUMMARY_DAYS = 5;

type Row = { kind: "expense" | "income"; amount: number; category: { name: string } | null };

export function monthSummary(month: string, rows: Row[], before: Row[]): MonthSummary | null {
  if (!rows.length) return null;
  let income = 0;
  let expense = 0;
  const byCategory = new Map<string, number>();
  for (const r of rows) {
    if (r.kind === "income") income += r.amount;
    else {
      expense += r.amount;
      if (r.category) byCategory.set(r.category.name, (byCategory.get(r.category.name) ?? 0) + r.amount);
    }
  }
  const top = [...byCategory].sort((a, b) => b[1] - a[1])[0];
  return {
    month,
    income,
    expense,
    top: top ? { category: top[0], amount: top[1] } : null,
    expenseBefore: before.reduce((s, r) => s + (r.kind === "expense" ? r.amount : 0), 0),
  };
}
