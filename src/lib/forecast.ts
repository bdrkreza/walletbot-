/**
 * How much will be left at the month's end (/bills): from what there is now, day by day, less a
 * usual day's spending, less the bills, installments, dues and DPS installments with a day, plus
 * the salary and repeating income still to come and savings paying out. Pure, so the screen and
 * the tests work it out the same way.
 *
 * Money others owe is not counted: it may come late or not at all. It is told apart instead.
 */
import { monthEnd } from "./format";
import type { Recurring } from "./recurring";
import { salaryDate } from "./salary";
import type { Upcoming } from "./upcoming";

/** Something with a day that moves the money: + comes in, − goes out. */
export interface ForecastItem {
  key: string;
  date: string;
  amount: number;
  kind: Upcoming["kind"] | "salary" | "income";
  title: string;
}

export interface Forecast {
  /** What there is now. */
  start: number;
  /** The last day looked at: the month's end, or the next month's in its last two days. */
  end: string;
  /** A usual day's spending, besides the items with a day. */
  daily: number;
  /** Each day from today to `end`, with what is left once it is over. */
  days: { date: string; balance: number }[];
  /** What is left on `end`. */
  final: number;
  /** The lowest it gets, and when. */
  low: { date: string; balance: number };
  /** The first day it goes below zero, if it does. */
  short: string | null;
  /** The items counted, by day. */
  items: ForecastItem[];
  /** Money others owe with a day in the window: not counted, told apart. */
  expected: number;
}

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);
export const addDays = (date: string, n: number) => new Date(at(date) + n * DAY).toISOString().slice(0, 10);
const round = (n: number) => Math.round(n);

/** How far the forecast looks: the month's end, or the next month's once only two days are left. */
export function horizon(today: string): string {
  const end = monthEnd(today.slice(0, 7));
  if ((at(end) - at(today)) / DAY >= 2) return end;
  return monthEnd(addDays(end, 1).slice(0, 7));
}

/**
 * A usual day's spending: the days from `lookback` days back (or the first entry) to yesterday,
 * with the heaviest tenth of them left out, since rent, a phone or a wedding gift is not a usual
 * day (and the bills with a day are counted on their own). Days with nothing spent count as 0.
 */
export function usualDay(spent: { date: string; amount: number }[], today: string, since: string | null, lookback = 60): number {
  if (!since) return 0;
  const from = since > addDays(today, -lookback) ? since : addDays(today, -lookback);
  const to = addDays(today, -1);
  if (from > to) return 0;
  const byDay = new Map<string, number>();
  for (const s of spent) if (s.date >= from && s.date <= to) byDay.set(s.date, (byDay.get(s.date) ?? 0) + s.amount);
  const totals: number[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) totals.push(byDay.get(d) ?? 0);
  totals.sort((a, b) => a - b);
  const keep = totals.slice(0, Math.max(1, Math.floor(totals.length * 0.9)));
  return round(keep.reduce((a, b) => a + b, 0) / keep.length);
}

/**
 * The items with a day from today to `end`: the upcoming list's (late ones count today), the
 * salary if this month's has not come yet, and repeating income not added yet.
 */
export function forecastItems(
  {
    upcoming,
    recurring,
    salary,
  }: { upcoming: Upcoming[]; recurring: Recurring[]; salary: { amount: number; day: number; lastMonth: string | null } | null },
  today: string,
  end: string,
): { items: ForecastItem[]; expected: number } {
  const items: ForecastItem[] = [];
  let expected = 0;
  for (const u of upcoming) {
    if (u.date > end) continue;
    if (u.kind === "get") {
      expected += u.amount;
      continue;
    }
    const sign = u.kind === "mature" ? 1 : -1;
    items.push({ key: u.key, date: u.date < today ? today : u.date, amount: sign * u.amount, kind: u.kind, title: u.title });
  }

  const months = [today.slice(0, 7)];
  if (end.slice(0, 7) !== months[0]) months.push(end.slice(0, 7));

  if (salary && salary.amount > 0 && salary.day > 0) {
    for (const m of months) {
      const date = salaryDate(m, salary.day);
      if (salary.lastMonth && m <= salary.lastMonth) continue;
      if (date < today || date > end) continue;
      items.push({ key: `salary:${m}`, date, amount: salary.amount, kind: "salary", title: "বেতন" });
    }
  }

  for (const r of recurring) {
    if (!r.active || r.kind !== "income") continue;
    for (const m of months) {
      const date = salaryDate(m, r.day);
      if (r.lastMonth && m <= r.lastMonth) continue;
      if (date < today || date > end) continue;
      items.push({ key: `income:${r.id}:${m}`, date, amount: r.amount, kind: "income", title: r.category });
    }
  }

  items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : 1));
  return { items, expected: round(expected) };
}

/**
 * Day by day from today: what there is now, less a usual day (today only what is left of it
 * after what today has cost so far), with the items on their days.
 */
export function forecast(
  { start, today, daily, spentToday, items, expected = 0 }: { start: number; today: string; daily: number; spentToday: number; items: ForecastItem[]; expected?: number },
  end = horizon(today),
): Forecast {
  const byDay = new Map<string, number>();
  for (const i of items) if (i.date >= today && i.date <= end) byDay.set(i.date, (byDay.get(i.date) ?? 0) + i.amount);

  const days: Forecast["days"] = [];
  let balance = start;
  let low = { date: today, balance: start };
  let short: string | null = start < 0 ? today : null;
  for (let d = today; d <= end; d = addDays(d, 1)) {
    balance += (byDay.get(d) ?? 0) - (d === today ? Math.max(0, daily - spentToday) : daily);
    const b = round(balance);
    days.push({ date: d, balance: b });
    if (b < low.balance) low = { date: d, balance: b };
    if (short === null && b < 0) short = d;
  }

  return {
    start: round(start),
    end,
    daily,
    days,
    final: days.length ? days[days.length - 1].balance : round(start),
    low,
    short,
    items: items.filter((i) => i.date >= today && i.date <= end),
    expected,
  };
}
