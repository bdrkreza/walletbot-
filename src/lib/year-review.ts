/**
 * The year told as a short story (/review): what came in and went out, where most of it went, the
 * heaviest month and day, the biggest single expense, the days without spending, and how it
 * compares with the year before. Pure, so the screen and the tests work it out the same way.
 */
import { addDays, daysIn } from "./challenges";

export interface ReviewRow {
  kind: "expense" | "income";
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  /** The category's name, "অন্যান্য" when none. */
  category: string;
  note: string | null;
}

export interface YearReview {
  year: number;
  /** The last day counted: today for this year, else 31 December. */
  until: string;
  income: number;
  expense: number;
  /** income − expense. */
  saved: number;
  /** Saved as a share of income, in whole percent; null without income. */
  rate: number | null;
  /** Entries written in the year, and the days that have any. */
  entries: number;
  daysWritten: number;
  /** Spending per day over the days counted (from the first entry ever, or 1 January). */
  perDay: number;
  /** The three categories most was spent on, with their share of all spending (whole percent). */
  top: { category: string; amount: number; share: number }[];
  /** The month most was spent in ("YYYY-MM"). */
  heaviestMonth: { month: string; amount: number } | null;
  /** The day most was spent on. */
  heaviestDay: { date: string; amount: number } | null;
  /** The biggest single expense. */
  biggest: { date: string; amount: number; category: string; note: string | null } | null;
  /** The weekday most was spent on (0 Sunday … 6 Saturday), over the year. */
  weekday: { day: number; amount: number } | null;
  /** Days without any expense, of the days counted, and the longest run of them. */
  freeDays: number;
  countedDays: number;
  bestRun: number;
  /** Spending against the year before, in whole percent (+ more, − less); null without one. */
  change: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The year a review is about when none is asked for: this one in December, else the last. */
export function reviewYear(today: string): number {
  const y = Number(today.slice(0, 4));
  return today.slice(5, 7) === "12" ? y : y - 1;
}

/**
 * Whether Home offers the year's story: from 15 December to 15 January, for the year just
 * ending or ended.
 */
export function offerYear(today: string): number | null {
  const y = Number(today.slice(0, 4));
  const md = today.slice(5);
  if (md >= "12-15") return y;
  if (md <= "01-15") return y - 1;
  return null;
}

/**
 * The review of `year` from its entries. `since` is the day of the first entry ever (days before
 * it are not counted as days without spending: the app can't know about them); `before` is the
 * year before's spending, or null when nothing was written then.
 */
export function yearReview(year: number, rows: ReviewRow[], today: string, since: string | null, before: number | null): YearReview {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const until = today < last ? today : last;
  const mine = rows.filter((r) => r.date >= first && r.date <= until && r.amount > 0);

  let income = 0;
  let expense = 0;
  const days = new Set<string>();
  const cats = new Map<string, number>();
  const months = new Map<string, number>();
  const spentOn = new Map<string, number>();
  const weekdays = new Map<number, number>();
  let biggest: YearReview["biggest"] = null;

  for (const r of mine) {
    days.add(r.date);
    if (r.kind === "income") {
      income += r.amount;
      continue;
    }
    expense += r.amount;
    cats.set(r.category, (cats.get(r.category) ?? 0) + r.amount);
    const month = r.date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + r.amount);
    spentOn.set(r.date, (spentOn.get(r.date) ?? 0) + r.amount);
    const wd = new Date(`${r.date}T12:00:00Z`).getUTCDay();
    weekdays.set(wd, (weekdays.get(wd) ?? 0) + r.amount);
    // The first of equal ones wins, so the answer doesn't depend on the rows' order beyond that.
    if (!biggest || r.amount > biggest.amount) biggest = { date: r.date, amount: r.amount, category: r.category, note: r.note };
  }
  income = round2(income);
  expense = round2(expense);

  const most = <K>(m: Map<K, number>) => {
    let best: [K, number] | null = null;
    for (const e of m) if (!best || e[1] > best[1]) best = e;
    return best;
  };
  const hm = most(months);
  const hd = most(spentOn);
  const wd = most(weekdays);

  // Days counted: from the first entry ever (or 1 January, if that was earlier) to `until`.
  const start = since === null ? null : since > first ? since : first;
  const countedDays = start === null || start > until ? 0 : daysIn(start, until);
  let freeDays = 0;
  let bestRun = 0;
  let run = 0;
  if (start !== null) {
    for (let d = start; d <= until; d = addDays(d, 1)) {
      if (spentOn.has(d)) run = 0;
      else {
        run++;
        freeDays++;
        if (run > bestRun) bestRun = run;
      }
    }
  }

  const top = [...cats.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([category, amount]) => ({ category, amount: round2(amount), share: expense > 0 ? Math.round((amount / expense) * 100) : 0 }));

  return {
    year,
    until,
    income,
    expense,
    saved: round2(income - expense),
    rate: income > 0 ? Math.round(((income - expense) / income) * 100) : null,
    entries: mine.length,
    daysWritten: days.size,
    perDay: countedDays > 0 ? Math.round(expense / countedDays) : 0,
    top,
    heaviestMonth: hm ? { month: hm[0], amount: round2(hm[1]) } : null,
    heaviestDay: hd ? { date: hd[0], amount: round2(hd[1]) } : null,
    biggest,
    weekday: wd ? { day: wd[0], amount: round2(wd[1]) } : null,
    freeDays,
    countedDays,
    bestRun,
    change: before && before > 0 ? Math.round(((expense - before) / before) * 100) : null,
  };
}
