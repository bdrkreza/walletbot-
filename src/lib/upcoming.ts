import { depositEvents, type Deposit } from "./deposits";
import { shiftMonth } from "./format";
import type { Installment } from "./installments";
import type { DebtRow } from "./queries";
import type { Recurring } from "./recurring";
import { salaryDate } from "./salary";

/**
 * What is coming in the days ahead, in one list: repeating expenses, installments, and dues with
 * a pay-back date. Anything already late is in it too, so nothing owed drops out of sight.
 * Repeating income is left out: this is about money to keep ready (and income stays private).
 */
export interface Upcoming {
  key: string;
  /** YYYY-MM-DD. */
  date: string;
  /** save: a DPS installment; mature: a savings scheme's profit or its end, money coming back. */
  kind: "bill" | "emi" | "pay" | "get" | "save" | "mature";
  /** A category, an installment's name or a person. */
  title: string;
  note: string | null;
  amount: number;
  /** Its day has passed. */
  late: boolean;
}

/** How far ahead the list looks. */
export const UPCOMING_DAYS = 30;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function upcoming(
  { recurring, installments, debts, deposits = [] }: { recurring: Recurring[]; installments: Installment[]; debts: DebtRow[]; deposits?: Deposit[] },
  today: string,
  days = UPCOMING_DAYS,
): Upcoming[] {
  const end = addDays(today, days);
  const out: Upcoming[] = [];

  // A repeating expense is added by the app on its day, so only days still to come count: this
  // month's if it isn't added yet, and each month after it inside the window (next month's for
  // the usual 30 days, a year's for the calendar file, lib/bill-calendar).
  for (const r of recurring) {
    if (!r.active || r.kind !== "expense") continue;
    for (let month = today.slice(0, 7); month <= end.slice(0, 7); month = shiftMonth(month, 1)) {
      const date = salaryDate(month, r.day);
      if (r.lastMonth && month <= r.lastMonth) continue;
      if (date < today || date > end) continue;
      out.push({ key: `bill:${r.id}:${month}`, date, kind: "bill", title: r.category, note: r.note, amount: r.amount, late: false });
    }
  }

  // Installments are paid by hand: every unpaid one up to the window's end, late ones included.
  for (const x of installments) {
    for (let k = x.paidCount; k < x.months; k++) {
      const date = salaryDate(shiftMonth(x.startMonth, k), x.day);
      if (date > end) break;
      out.push({ key: `emi:${x.id}:${k}`, date, kind: "emi", title: x.name, note: null, amount: x.monthly, late: date < today });
    }
  }

  for (const d of debts) {
    if (!d.due_on || d.due_on > end) continue;
    out.push({ key: `due:${d.id}`, date: d.due_on, kind: d.direction === "borrowed" ? "pay" : "get", title: d.person, note: d.note, amount: d.amount, late: d.due_on < today });
  }

  // Savings schemes: a DPS installment to keep ready, and money coming back (profit, the end).
  for (const d of deposits) {
    for (const e of depositEvents(d, today, end)) {
      out.push({ key: `dep:${d.id}:${e.date}:${e.kind}`, date: e.date, kind: e.kind === "installment" ? "save" : "mature", title: d.name, note: null, amount: e.amount, late: false });
    }
  }

  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : 1));
}
