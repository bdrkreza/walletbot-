/**
 * Things bought again and again at about the same gap (a gas cylinder every 40 days, rice every
 * three weeks, medicine every month): when the next one will be needed, worked out from the gaps
 * between the times it was bought. Shown on the shopping list (/shopping) a few days ahead, with
 * a notice the night before. Pure, so the screen, the cron and the tests work it out the same way.
 */
import { noteKey } from "./repeats";
import type { BaseUnit } from "./prices";

export interface RestockRow {
  date: string;
  amount: number;
  /** The category's name. */
  category: string;
  note: string | null;
  /** From the price book, when the entry was one thing with a quantity. */
  item?: string | null;
  qty?: number | null;
  unit?: BaseUnit | null;
}

export interface Restock {
  /** Stays the same between purchases. */
  key: string;
  name: string;
  category: string;
  /** The latest price paid. */
  amount: number;
  /** The latest quantity, when the price book has it. */
  qty: number | null;
  unit: BaseUnit | null;
  /** The usual gap, in days. */
  every: number;
  /** Times bought in the year looked at. */
  times: number;
  last: string;
  next: string;
  /** Days until it is needed: 0 today, below 0 when it is past. */
  left: number;
}

/** How far back to look, in days. */
export const RESTOCK_DAYS = 365;
/** Shown from this many days before it is needed. */
export const SOON_DAYS = 5;
/** Gaps shorter than this are everyday shopping, longer ones too rare to tell. */
const SHORTEST = 7;
const LONGEST = 120;
/** How far the gaps may stray from the usual one, as a share of it, and the band each must keep to. */
const STRAY = 0.35;
const BAND = [0.5, 1.8] as const;
/** At most this many are shown. */
const MOST = 6;

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);
const between = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);
export const addDays = (date: string, n: number) => new Date(at(date) + n * DAY).toISOString().slice(0, 10);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** A note as it reads, less its tags and figures: "গ্যাস সিলিন্ডার #বাসা ১৪৫০" → "গ্যাস সিলিন্ডার". */
function shownName(note: string): string {
  return note
    .replace(/#\S+/g, " ")
    .replace(/[0-9০-৯.,৳/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

/**
 * What will be needed soon (within SOON_DAYS, or already past), soonest first. `rows` are the
 * expenses of the last RESTOCK_DAYS days; `recurring` the repeating entries, whose spending is
 * left out (it is written by itself). An entry with neither an item nor a note says too little.
 */
export function findRestock(rows: RestockRow[], today: string, recurring: { kind: string; category: string; amount: number }[] = []): Restock[] {
  const groups = new Map<string, RestockRow[]>();
  for (const r of rows) {
    if (r.amount <= 0 || r.date > today || between(r.date, today) >= RESTOCK_DAYS) continue;
    const key = noteKey(r.item || r.note);
    if (key.length < 2) continue;
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }

  const out: Restock[] = [];
  for (const [key, list] of groups) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    const dates = [...new Set(list.map((r) => r.date))];
    if (dates.length < 3) continue;
    const gaps = dates.slice(1).map((d, i) => between(dates[i], d));
    const every = median(gaps);
    if (every < SHORTEST || every > LONGEST) continue;
    if (median(gaps.map((g) => Math.abs(g - every))) > every * STRAY) continue;
    // Every gap near the usual one; with four or more, one may be off (a time not written down).
    const off = gaps.filter((g) => g < every * BAND[0] || g > every * BAND[1]).length;
    if (off > (gaps.length >= 4 ? 1 : 0)) continue;
    const last = dates[dates.length - 1];
    // Not bought for twice the usual gap: given up, or bought elsewhere under another name.
    if (between(last, today) > every * 2) continue;
    const latest = list[list.length - 1];
    if (recurring.some((x) => x.kind === "expense" && x.category === latest.category && Math.abs(x.amount - latest.amount) <= latest.amount * 0.15)) continue;
    const next = addDays(last, Math.round(every));
    const left = between(today, next);
    if (left > SOON_DAYS) continue;
    const withItem = [...list].reverse().find((r) => r.item);
    out.push({
      key,
      name: withItem?.item || shownName(latest.note ?? "") || key,
      category: latest.category,
      amount: latest.amount,
      qty: withItem?.qty ?? null,
      unit: withItem?.unit ?? null,
      every: Math.round(every),
      times: dates.length,
      last,
      next,
      left,
    });
  }
  return out.sort((a, b) => a.next.localeCompare(b.next) || b.amount - a.amount).slice(0, MOST);
}

/** Tonight's notice names these: needed tomorrow. */
export const neededTomorrow = (list: Restock[]) => list.filter((r) => r.left === 1);
