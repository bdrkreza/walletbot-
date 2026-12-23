/**
 * The warranty book (/warranty): when each warranty ends, how much of it is used, and which
 * nights a notice goes out (a month before, and the day before). Pure, so the screen, the cron
 * and the tests work it out the same way.
 */

export interface Warranty {
  id: string;
  name: string;
  /** YYYY-MM-DD */
  bought: string;
  /** How long it lasts, in months. */
  months: number;
  seller: string | null;
  amount: number | null;
  note: string | null;
  /** The expense it was bought with, when kept from one. */
  tx: string | null;
}

/** The lengths offered in one tap; any other can be typed. */
export const LENGTHS = [6, 12, 24, 36, 60] as const;
/** "Ends soon" from this many days before. */
export const SOON_DAYS = 30;
/** The longest warranty kept, in months (20 years). */
export const MAX_MONTHS = 240;

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);
export const addDays = (date: string, n: number) => new Date(at(date) + n * DAY).toISOString().slice(0, 10);

/**
 * The last day it covers: the day before the same date `months` later (bought on 15 January with
 * a year's warranty: covered to 14 January). A date the later month doesn't have (31st) falls on
 * its last day first.
 */
export function endOf(bought: string, months: number): string {
  const [y, m, d] = bought.split("-").map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const same = `${year}-${String(month).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
  return addDays(same, -1);
}

export type WarrantyState = "active" | "soon" | "ended";

export interface WarrantyView {
  end: string;
  /** Days left, today counted; 0 once it has ended. */
  left: number;
  /** How much of it has passed, 0 to 1. */
  used: number;
  state: WarrantyState;
}

export function warrantyView(w: Pick<Warranty, "bought" | "months">, today: string): WarrantyView {
  const end = endOf(w.bought, w.months);
  const left = today > end ? 0 : Math.round((at(end) - at(today)) / DAY) + 1;
  const whole = Math.max(1, Math.round((at(end) - at(w.bought)) / DAY) + 1);
  const used = Math.min(1, Math.max(0, (whole - left) / whole));
  return { end, left, used, state: left === 0 ? "ended" : left <= SOON_DAYS ? "soon" : "active" };
}

/** Ending soonest first; ended ones last, the latest ended first. */
export function warrantyOrder(list: Warranty[], today: string): Warranty[] {
  return [...list].sort((a, b) => {
    const x = warrantyView(a, today);
    const y = warrantyView(b, today);
    if ((x.state === "ended") !== (y.state === "ended")) return x.state === "ended" ? 1 : -1;
    if (x.state === "ended") return x.end < y.end ? 1 : x.end > y.end ? -1 : 0;
    return x.end < y.end ? -1 : x.end > y.end ? 1 : a.name.localeCompare(b.name);
  });
}

/**
 * The notice due tonight for a warranty, if any: "month" when it ends in SOON_DAYS days, "tomorrow"
 * when it ends tomorrow (a warranty shorter than that gets only the second).
 */
export function noticeTonight(w: Pick<Warranty, "bought" | "months">, today: string): "month" | "tomorrow" | null {
  const end = endOf(w.bought, w.months);
  if (end === addDays(today, 1)) return "tomorrow";
  if (end === addDays(today, SOON_DAYS) && addDays(w.bought, SOON_DAYS) < end) return "month";
  return null;
}
