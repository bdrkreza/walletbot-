/**
 * Spending habits (/habits): on which days of the week and in which part of the month the money
 * goes, and the categories that keep to a day or a part of the month of their own. Worked out
 * from the expenses of the last 3, 6 or 12 months, today left out (it isn't over yet), and from
 * the first entry on, so a new account isn't measured against days it never wrote down.
 *
 * Every figure is an average a day: a weekday's spending over the number of such days in the
 * period, so a period with five Fridays and four Mondays compares fairly. A big one-off buy (a
 * fridge, a year's school fees) would make its weekday look heavy, so such entries are left out
 * unless asked for (`withBig`): 8 times the usual entry, and at least ৳2,000.
 */
import { addDays } from "./challenges";

/** The periods to look back over, in days. */
export const HABIT_PERIODS = [90, 180, 365] as const;
export type HabitPeriod = (typeof HABIT_PERIODS)[number];

/** One expense: its day, amount and category name. */
export interface HabitSpend {
  date: string;
  amount: number;
  category: string;
}

/** The week as Bangladesh counts it, Saturday first (numbers as getUTCDay gives them). */
export const WEEK = [6, 0, 1, 2, 3, 4, 5] as const;
/** The weekend: Friday and Saturday. */
export const WEEKEND: readonly number[] = [5, 6];

/** The three parts of a month: 1–10, 11–20, 21 to the end. */
export const MONTH_PARTS = ["start", "middle", "end"] as const;
export type MonthPart = (typeof MONTH_PARTS)[number];

/** Fewer days than this, or fewer days with spending, says too little to call a habit. */
export const MIN_DAYS = 28;
export const MIN_SPEND_DAYS = 10;

/** A big one-off buy: this many times the median entry, and at least BIG_FLOOR. */
const BIG_TIMES = 8;
const BIG_FLOOR = 2000;

/** A category's habit is noted only when it is this big a share of the spending... */
const CAT_SHARE = 0.05;
/** ...and spent on at least this many days. */
const CAT_DAYS = 4;
/** At most this many category habits, the strongest first. */
const MAX_NOTES = 5;

export const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

export function partOf(date: string): MonthPart {
  const d = Number(date.slice(8, 10));
  return d <= 10 ? "start" : d <= 20 ? "middle" : "end";
}

const round = (n: number) => Math.round(n);

/** The amount at or above which an entry counts as a big one-off buy. */
export function bigLine(amounts: number[]): number {
  if (amounts.length === 0) return Infinity;
  const sorted = [...amounts].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.max(BIG_FLOOR, median * BIG_TIMES);
}

/** A category that keeps to a weekday or a part of the month. */
export type HabitNote =
  | { category: string; kind: "weekday"; day: number; share: number; lift: number }
  | { category: string; kind: "part"; part: MonthPart; share: number; lift: number };

export interface Habits {
  /** The days measured: from the later of the period's start and the first entry, to yesterday. */
  from: string;
  to: string;
  days: number;
  /** Days with any spending counted. */
  spendDays: number;
  total: number;
  /** The average day. */
  daily: number;
  /** Saturday first: each weekday's average day and how many of it there were. */
  week: { day: number; avg: number; count: number }[];
  /** The weekday with the highest and the lowest average. */
  heaviest: number | null;
  lightest: number | null;
  /** The average day at the weekend (Friday, Saturday) and on the other days. */
  weekend: number;
  workdays: number;
  /** Each part of the month's average day. */
  parts: { part: MonthPart; avg: number }[];
  /** Each day of the month's average (index 0 is the 1st); null for a day the period didn't have. */
  dom: (number | null)[];
  notes: HabitNote[];
  /** The big one-off buys: how many, their sum, and whether they are counted in the figures. */
  big: { count: number; sum: number; counted: boolean };
  /** False when there is too little to go by. */
  enough: boolean;
}

/** The habits in the `period` days before today. */
export function habits(spends: HabitSpend[], today: string, period: number, withBig = false): Habits {
  const to = addDays(today, -1);
  let from = addDays(today, -period);
  const inRange = spends.filter((s) => s.amount > 0 && s.date >= from && s.date <= to);
  const first = inRange.reduce<string | null>((min, s) => (min === null || s.date < min ? s.date : min), null);
  if (first && first > from) from = first;

  const cut = bigLine(inRange.map((s) => s.amount));
  const bigOnes = inRange.filter((s) => s.amount >= cut);
  const used = withBig ? inRange : inRange.filter((s) => s.amount < cut);

  const byDate = new Map<string, number>();
  for (const s of used) byDate.set(s.date, (byDate.get(s.date) ?? 0) + s.amount);

  const wTotal = Array(7).fill(0);
  const wCount = Array(7).fill(0);
  const pTotal: Record<MonthPart, number> = { start: 0, middle: 0, end: 0 };
  const pCount: Record<MonthPart, number> = { start: 0, middle: 0, end: 0 };
  const dTotal = Array(31).fill(0);
  const dCount = Array(31).fill(0);
  let days = 0;
  let total = 0;
  if (first) {
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const amount = byDate.get(d) ?? 0;
      const w = weekdayOf(d);
      const p = partOf(d);
      const dom = Number(d.slice(8, 10)) - 1;
      days++;
      total += amount;
      wTotal[w] += amount;
      wCount[w]++;
      pTotal[p] += amount;
      pCount[p]++;
      dTotal[dom] += amount;
      dCount[dom]++;
    }
  }
  const avg = (sum: number, count: number) => (count ? round(sum / count) : 0);

  const week = WEEK.map((day) => ({ day, avg: avg(wTotal[day], wCount[day]), count: wCount[day] }));
  const seen = week.filter((w) => w.count > 0);
  const heaviest = seen.length ? seen.reduce((a, b) => (b.avg > a.avg ? b : a)).day : null;
  const lightest = seen.length ? seen.reduce((a, b) => (b.avg < a.avg ? b : a)).day : null;
  const endSum = WEEKEND.reduce((sum, w) => sum + wTotal[w], 0);
  const endCount = WEEKEND.reduce((sum, w) => sum + wCount[w], 0);

  // A category's habit: most of it on one weekday, or in one part of the month, well above what
  // that weekday's or part's share of the days would give.
  const cats = new Map<string, HabitSpend[]>();
  for (const s of used) cats.set(s.category, [...(cats.get(s.category) ?? []), s]);
  const notes: HabitNote[] = [];
  for (const [category, list] of cats) {
    const sum = list.reduce((a, s) => a + s.amount, 0);
    if (total <= 0 || sum < total * CAT_SHARE || new Set(list.map((s) => s.date)).size < CAT_DAYS) continue;
    const w = Array(7).fill(0);
    const p: Record<MonthPart, number> = { start: 0, middle: 0, end: 0 };
    for (const s of list) {
      w[weekdayOf(s.date)] += s.amount;
      p[partOf(s.date)] += s.amount;
    }
    const best: HabitNote[] = [];
    const topDay = WEEK.reduce((a, b) => (w[b] > w[a] ? b : a));
    const dayShare = w[topDay] / sum;
    const dayLift = wCount[topDay] ? dayShare / (wCount[topDay] / days) : 0;
    if (dayShare >= 0.3 && dayLift >= 1.8) best.push({ category, kind: "weekday", day: topDay, share: dayShare, lift: dayLift });
    const topPart = MONTH_PARTS.reduce((a, b) => (p[b] > p[a] ? b : a));
    const partShare = p[topPart] / sum;
    const partLift = pCount[topPart] ? partShare / (pCount[topPart] / days) : 0;
    if (partShare >= 0.5 && partLift >= 1.5) best.push({ category, kind: "part", part: topPart, share: partShare, lift: partLift });
    if (best.length) notes.push(best.reduce((a, b) => (b.lift > a.lift ? b : a)));
  }
  notes.sort((a, b) => b.lift - a.lift);

  return {
    from,
    to,
    days,
    spendDays: byDate.size,
    total: round(total),
    daily: avg(total, days),
    week,
    heaviest,
    lightest,
    weekend: avg(endSum, endCount),
    workdays: avg(total - endSum, days - endCount),
    parts: MONTH_PARTS.map((part) => ({ part, avg: avg(pTotal[part], pCount[part]) })),
    dom: dTotal.map((sum, i) => (dCount[i] ? round(sum / dCount[i]) : null)),
    notes: notes.slice(0, MAX_NOTES),
    big: { count: bigOnes.length, sum: round(bigOnes.reduce((a, s) => a + s.amount, 0)), counted: withBig },
    enough: days >= MIN_DAYS && byDate.size >= MIN_SPEND_DAYS,
  };
}

/** How much more (above 0) or less (below 0) `a` is than `b`, as a whole percent. */
export function lift(a: number, b: number): number {
  return b > 0 ? Math.round((a / b - 1) * 100) : 0;
}
