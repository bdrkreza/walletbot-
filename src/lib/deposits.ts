/**
 * Savings schemes (/deposits): a DPS (a sum put in every month), an FDR (a sum put in once) and
 * sanchayapatra (savings certificates: a sum put in once, profit paid every month, every three
 * months, or at the end). What each is worth now, what it comes to at the end, and what is due
 * next, worked out from what was written down: nothing is tracked by hand.
 *
 * The figures are estimates, as a bank's are: a DPS earns monthly compound profit on what is in,
 * an FDR and sanchayapatra simple profit on the sum for the term; the tax at source is taken off
 * the profit. A DPS's installments are taken as paid on their days.
 */

export const DEPOSIT_KINDS = ["dps", "fdr", "sanchay"] as const;
export type DepositKind = (typeof DEPOSIT_KINDS)[number];
export const isDepositKind = (k: unknown): k is DepositKind => typeof k === "string" && (DEPOSIT_KINDS as readonly string[]).includes(k);

/** How often sanchayapatra pays its profit, in months; 0 is all at the end (an FDR's way too). */
export const PAYOUTS = [0, 1, 3] as const;
export type Payout = (typeof PAYOUTS)[number];

export interface Deposit {
  id: string;
  kind: DepositKind;
  name: string;
  /** A DPS's monthly installment; the sum put in for an FDR or sanchayapatra. */
  amount: number;
  /** Profit, percent a year. */
  rate: number;
  /** The day it was opened (a DPS's first installment). */
  start: string;
  months: number;
  /** Sanchayapatra only: months between profit payments (0: at the end). */
  every: Payout;
  /** Tax at source on the profit, percent. */
  tax: number;
  /** Taken out, or closed before its end: kept for the record, counted nowhere. */
  closed: boolean;
}

/** A date some months on, on the same day, or the month's last when it has no such day. */
export function addMonths(date: string, n: number): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + n;
  const day = Number(date.slice(8, 10));
  const year = y + Math.floor(m / 12);
  const month = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** Whole months from one date to another, counting a month only once its day has come. */
function monthsBetween(from: string, to: string): number {
  if (to < from) return 0;
  let n = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
  if (addMonths(from, n) > to) n--;
  return Math.max(0, n);
}

const paisa = (n: number) => Math.round(n * 100) / 100;

/** A DPS's value after `paid` installments, each in from the start of its month, after `held` months. */
function dpsValue(monthly: number, rate: number, paid: number, held: number): number {
  const i = rate / 1200;
  if (paid <= 0) return 0;
  if (i === 0) return monthly * paid;
  // Each installment k (0-based) has been in for held - k months.
  let total = 0;
  for (let k = 0; k < paid; k++) total += monthly * (1 + i) ** Math.max(0, held - k);
  return total;
}

export type DepositEventKind = "installment" | "profit" | "maturity";

export interface DepositEvent {
  date: string;
  kind: DepositEventKind;
  /** What is paid in (an installment) or comes out (profit after tax; at the end, sum and profit). */
  amount: number;
}

export interface DepositState {
  /** The last day of its term. */
  ends: string;
  /** Its term is over. */
  matured: boolean;
  /** Money put in so far. */
  putIn: number;
  /** What it is worth now: what is in, with the profit earned and not yet paid out (after tax). */
  now: number;
  /** All the profit over the whole term, after tax. */
  profit: number;
  /** What comes out at the end: the sum in, and any profit not paid out on the way. */
  atEnd: number;
  /** Profit already paid out (sanchayapatra paying on the way), after tax. */
  paidOut: number;
  /** The next thing due: an installment, a profit payment or the end. */
  next: DepositEvent | null;
}

const afterTax = (profit: number, tax: number) => profit * (1 - Math.min(Math.max(tax, 0), 100) / 100);

/** Where a scheme stands on `today`. */
export function depositState(d: Deposit, today: string): DepositState {
  const ends = addMonths(d.start, d.months);
  const matured = today >= ends;
  const held = Math.min(d.months, monthsBetween(d.start, today));

  if (d.kind === "dps") {
    // Installments on the start's day each month; the first on the day it was opened.
    const paid = today < d.start ? 0 : Math.min(d.months, monthsBetween(d.start, today) + 1);
    const putIn = paisa(d.amount * paid);
    const gross = dpsValue(d.amount, d.rate, d.months, d.months);
    const profit = paisa(afterTax(gross - d.amount * d.months, d.tax));
    const nowGross = dpsValue(d.amount, d.rate, paid, held);
    const now = paisa(putIn + afterTax(nowGross - putIn, d.tax));
    const atEnd = paisa(d.amount * d.months + profit);
    const next: DepositEvent | null = matured
      ? null
      : paid < d.months
        ? { date: addMonths(d.start, paid), kind: "installment", amount: d.amount }
        : { date: ends, kind: "maturity", amount: atEnd };
    return { ends, matured, putIn, now: matured ? atEnd : now, profit, atEnd, paidOut: 0, next };
  }

  // An FDR, or sanchayapatra: the sum in once, simple profit on it for the term.
  const every = d.kind === "sanchay" ? d.every : 0;
  const yearly = (d.amount * d.rate) / 100;
  const profit = paisa(afterTax((yearly * d.months) / 12, d.tax));
  const putIn = today < d.start ? 0 : d.amount;
  if (every === 0) {
    const atEnd = paisa(d.amount + profit);
    const earned = afterTax((yearly * held) / 12, d.tax);
    return {
      ends,
      matured,
      putIn,
      now: matured ? atEnd : paisa(putIn + (putIn ? earned : 0)),
      profit,
      atEnd,
      paidOut: 0,
      next: matured ? null : { date: ends, kind: "maturity", amount: atEnd },
    };
  }
  // Profit paid every `every` months; the last payment comes with the sum, at the end.
  const each = paisa(afterTax((yearly * every) / 12, d.tax));
  const payments = Math.floor(d.months / every);
  const done = Math.min(payments, Math.floor(held / every));
  const paidOut = paisa(each * done);
  const atEnd = d.amount;
  let next: DepositEvent | null = null;
  if (!matured) {
    const k = done + 1;
    const date = addMonths(d.start, k * every);
    next = k >= payments || date >= ends ? { date: ends, kind: "maturity", amount: paisa(d.amount + each) } : { date, kind: "profit", amount: each };
  }
  return { ends, matured, putIn, now: matured ? atEnd : putIn, profit, atEnd, paidOut, next };
}

/** What is due between two days (both included), for the upcoming list and the night's reminder. */
export function depositEvents(d: Deposit, from: string, to: string): DepositEvent[] {
  if (d.closed) return [];
  const ends = addMonths(d.start, d.months);
  const out: DepositEvent[] = [];
  if (d.kind === "dps") {
    for (let k = 0; k < d.months; k++) {
      const date = addMonths(d.start, k);
      if (date > to) break;
      if (date >= from) out.push({ date, kind: "installment", amount: d.amount });
    }
  } else if (d.kind === "sanchay" && d.every > 0) {
    const each = paisa(afterTax((d.amount * d.rate * d.every) / 1200, d.tax));
    for (let k = 1; k * d.every < d.months; k++) {
      const date = addMonths(d.start, k * d.every);
      if (date > to) break;
      if (date >= from) out.push({ date, kind: "profit", amount: each });
    }
  }
  if (ends >= from && ends <= to) out.push({ date: ends, kind: "maturity", amount: depositState(d, ends).atEnd + (d.kind === "sanchay" && d.every > 0 ? paisa(afterTax((d.amount * d.rate * d.every) / 1200, d.tax)) : 0) });
  return out;
}

/** The schemes not closed together (one past its end still holds the money until it is taken out). */
export function depositsTotal(list: Deposit[], today: string): { putIn: number; now: number; atEnd: number } {
  let putIn = 0;
  let now = 0;
  let atEnd = 0;
  for (const d of list) {
    if (d.closed) continue;
    const s = depositState(d, today);
    putIn += s.putIn;
    now += s.now;
    atEnd += s.atEnd;
  }
  return { putIn: paisa(putIn), now: paisa(now), atEnd: paisa(atEnd) };
}
