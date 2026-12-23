/**
 * The wish list (/wishlist): something wanted is written down with its price and left to wait a
 * few days. When the wait is over the app asks whether it is still wanted: bought, not needed
 * (the money counts as saved), saved up for as a goal, or another week to think. Pure, so the
 * screen, the cron and the tests work it out the same way.
 */

export type WishState = "waiting" | "bought" | "skipped" | "saving";

export interface Wish {
  id: string;
  name: string;
  amount: number;
  note: string | null;
  /** The day it was written down (YYYY-MM-DD). */
  since: string;
  /** The day the wait ends. */
  until: string;
  state: WishState;
  /** The day it was decided; null while waiting. */
  decided: string | null;
}

/** The waits offered in one tap, in days. */
export const WAITS = [3, 7, 14, 30] as const;
/** "Think a little longer" adds this many days. */
export const MORE_DAYS = 7;
/** The longest wait (a year). */
export const MAX_WAIT = 366;

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);
export const addDays = (date: string, n: number) => new Date(at(date) + n * DAY).toISOString().slice(0, 10);
const between = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);

/** How long to wait, by the price: the dearer it is, the longer to think. */
export function suggestWait(amount: number): number {
  if (amount < 2_000) return 3;
  if (amount < 10_000) return 7;
  if (amount < 50_000) return 14;
  return 30;
}

export interface WishView {
  /** Days still to wait; 0 once the wait is over. */
  left: number;
  /** The wait is over and nothing is decided yet. */
  ready: boolean;
  /** How much of the wait has passed, 0 to 1. */
  waited: number;
}

export function wishView(w: Pick<Wish, "since" | "until" | "state">, today: string): WishView {
  const left = Math.max(0, between(today, w.until));
  const whole = Math.max(1, between(w.since, w.until));
  return { left, ready: w.state === "waiting" && left === 0, waited: Math.min(1, Math.max(0, 1 - left / whole)) };
}

/**
 * Waiting ones first, the wait ending soonest (or over longest) first, then decided ones,
 * the latest decided first.
 */
export function wishOrder(list: Wish[]): Wish[] {
  return [...list].sort((a, b) => {
    const aw = a.state === "waiting";
    const bw = b.state === "waiting";
    if (aw !== bw) return aw ? -1 : 1;
    if (!aw) return (b.decided ?? "").localeCompare(a.decided ?? "") || b.since.localeCompare(a.since);
    return a.until.localeCompare(b.until) || a.name.localeCompare(b.name);
  });
}

export interface WishTotals {
  /** Still waiting: how many and what they come to. */
  waiting: number;
  waitingSum: number;
  /** Decided against this year: the money kept. */
  skipped: number;
  skippedSum: number;
  /** Bought this year after the wait. */
  bought: number;
  boughtSum: number;
}

/** The year's figures (decisions made in `year`, YYYY), and what still waits. */
export function wishTotals(list: Wish[], year: string): WishTotals {
  const out: WishTotals = { waiting: 0, waitingSum: 0, skipped: 0, skippedSum: 0, bought: 0, boughtSum: 0 };
  for (const w of list) {
    if (w.state === "waiting") {
      out.waiting++;
      out.waitingSum += w.amount;
    } else if (w.decided?.startsWith(year)) {
      if (w.state === "skipped") {
        out.skipped++;
        out.skippedSum += w.amount;
      } else if (w.state === "bought") {
        out.bought++;
        out.boughtSum += w.amount;
      }
    }
  }
  return out;
}

/** Whether tonight's notice should name this wish: its wait ends today. */
export const endsTonight = (w: Pick<Wish, "until" | "state">, today: string) => w.state === "waiting" && w.until === today;
