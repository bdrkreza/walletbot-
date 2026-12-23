/**
 * The business book (/business): a small shop's or a side business's money, kept apart from the
 * household's. Four kinds of line, as a shopkeeper's khata has them:
 * - `sale`: sold, paid now, or on credit (`credit`: the customer owes it);
 * - `cost`: bought or spent for the business, paid now, or on credit (owed to the supplier);
 * - `got`: a customer paying back what they owed;
 * - `paid`: paying a supplier back.
 * The month's profit is its sales less its costs, credit ones included (they were sold or bought
 * that month); the cash that came and went counts only money that moved. A party (a customer or a
 * supplier, one name however it is spelled) owes what was sold to them on credit less what they
 * paid back; the business owes a supplier the same way round.
 */
import { shiftMonth } from "./format";

export const BIZ_KINDS = ["sale", "cost", "got", "paid"] as const;
export type BizKind = (typeof BIZ_KINDS)[number];
export const isBizKind = (v: unknown): v is BizKind => typeof v === "string" && (BIZ_KINDS as readonly string[]).includes(v);

export const PARTY_MAX = 60;
export const BIZ_NOTE_MAX = 200;
/** The months the trend shows, this one included. */
export const TREND_MONTHS = 6;
/** How far back the screen holds every line; older lines come in only as what each party still owes. */
export const BIZ_MONTHS = 12;

export interface BizEntry {
  id: string;
  kind: BizKind;
  amount: number;
  /** The customer or supplier; needed for credit and for paying back. */
  party: string | null;
  /** A sale or a cost on credit. */
  credit: boolean;
  note: string | null;
  date: string;
}

/** What a party owed before the lines the screen holds, worked out on the server. */
export interface PartyCarry {
  name: string;
  /** They owe the business. */
  owed: number;
  /** The business owes them. */
  owes: number;
  last: string;
}

/** Needs a party: credit, and paying back. */
export const needsParty = (kind: BizKind, credit: boolean) => kind === "got" || kind === "paid" || credit;

export function cleanParty(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, PARTY_MAX).trim() : "";
}

/** "করিম ভাই " and "করিম ভাই", "Rahim" and "rahim": one party. */
export const partyKey = (name: string) => cleanParty(name).toLowerCase();

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface BizMonth {
  sales: number;
  costs: number;
  profit: number;
  /** Of the sales and the costs, how much was on credit. */
  creditSales: number;
  creditCosts: number;
  /** Money that came in (cash sales, customers paying back) and went out (cash costs, suppliers paid). */
  cashIn: number;
  cashOut: number;
  count: number;
}

/** A month's figures (`month` as YYYY-MM). */
export function bizMonth(entries: BizEntry[], month: string): BizMonth {
  const m: BizMonth = { sales: 0, costs: 0, profit: 0, creditSales: 0, creditCosts: 0, cashIn: 0, cashOut: 0, count: 0 };
  for (const e of entries) {
    if (e.date.slice(0, 7) !== month) continue;
    m.count++;
    if (e.kind === "sale") {
      m.sales += e.amount;
      if (e.credit) m.creditSales += e.amount;
      else m.cashIn += e.amount;
    } else if (e.kind === "cost") {
      m.costs += e.amount;
      if (e.credit) m.creditCosts += e.amount;
      else m.cashOut += e.amount;
    } else if (e.kind === "got") m.cashIn += e.amount;
    else m.cashOut += e.amount;
  }
  return {
    sales: round2(m.sales),
    costs: round2(m.costs),
    profit: round2(m.sales - m.costs),
    creditSales: round2(m.creditSales),
    creditCosts: round2(m.creditCosts),
    cashIn: round2(m.cashIn),
    cashOut: round2(m.cashOut),
    count: m.count,
  };
}

/** The last `n` months' sales, costs and profit, oldest first, ending with `month`. */
export function bizTrend(entries: BizEntry[], month: string, n = TREND_MONTHS): ({ month: string } & BizMonth)[] {
  return Array.from({ length: n }, (_, i) => {
    const m = shiftMonth(month, i - (n - 1));
    return { month: m, ...bizMonth(entries, m) };
  });
}

export interface Party {
  key: string;
  /** As most recently written. */
  name: string;
  /** What they owe the business, after what they paid back (below 0: paid ahead). */
  owed: number;
  /** What the business owes them. */
  owes: number;
  last: string;
}

/** Every party with what is open each way, from the older carry and the lines held. */
export function bizParties(entries: BizEntry[], carry: PartyCarry[] = []): Party[] {
  const map = new Map<string, Party & { nameOn: string }>();
  const at = (name: string, date: string) => {
    const key = partyKey(name);
    let p = map.get(key);
    if (!p) {
      p = { key, name: cleanParty(name), nameOn: date, owed: 0, owes: 0, last: date };
      map.set(key, p);
    }
    if (date >= p.nameOn) {
      p.name = cleanParty(name);
      p.nameOn = date;
    }
    if (date > p.last) p.last = date;
    return p;
  };
  for (const c of carry) {
    if (!partyKey(c.name)) continue;
    const p = at(c.name, c.last);
    p.owed += c.owed;
    p.owes += c.owes;
  }
  for (const e of entries) {
    const name = cleanParty(e.party);
    if (!name) continue;
    const p = at(name, e.date);
    if (e.kind === "sale" && e.credit) p.owed += e.amount;
    else if (e.kind === "got") p.owed -= e.amount;
    else if (e.kind === "cost" && e.credit) p.owes += e.amount;
    else if (e.kind === "paid") p.owes -= e.amount;
  }
  return [...map.values()].map((p) => ({ key: p.key, name: p.name, owed: round2(p.owed), owes: round2(p.owes), last: p.last }));
}

/** Customers who owe, most first, and suppliers owed, most first, with the totals. */
export function openCredit(parties: Party[]) {
  const toGet = parties.filter((p) => p.owed > 0).sort((a, b) => b.owed - a.owed);
  const toPay = parties.filter((p) => p.owes > 0).sort((a, b) => b.owes - a.owes);
  return {
    toGet,
    toPay,
    getTotal: round2(toGet.reduce((a, p) => a + p.owed, 0)),
    payTotal: round2(toPay.reduce((a, p) => a + p.owes, 0)),
  };
}

/** A party's lines, newest first. */
export const partyLines = (entries: BizEntry[], key: string) =>
  entries.filter((e) => e.party && partyKey(e.party) === key).sort((a, b) => b.date.localeCompare(a.date));

/** The party names known, most recently used first, for the form to offer. */
export function knownParties(entries: BizEntry[], carry: PartyCarry[] = []): string[] {
  return bizParties(entries, carry)
    .sort((a, b) => b.last.localeCompare(a.last))
    .map((p) => p.name);
}
