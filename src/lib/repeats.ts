/**
 * Spending that looks like it comes every month (/recurring): the same thing, at about the same
 * amount, once a month, three months or more and still going, such as Netflix, the internet bill
 * or a phone pack. Offered to be made a repeating entry in one tap. Pure, so the screen and the
 * tests work it out the same way.
 */
import type { WalletId } from "./wallets";

export interface SpendRow {
  date: string;
  amount: number;
  /** The category's name. */
  category: string;
  sub: string | null;
  note: string | null;
  wallet: WalletId;
}

export interface Repeat {
  /** Stays the same from month to month, so "not this one" is remembered. */
  key: string;
  category: string;
  sub: string | null;
  note: string | null;
  /** The latest amount. */
  amount: number;
  /** The usual day of the month. */
  day: number;
  wallet: WalletId;
  /** The months it was seen in, and the latest day. */
  months: number;
  last: string;
  /** This month's is already written down: the repeating entry starts next month. */
  paidThisMonth: boolean;
}

/** How far back to look, in months, this one included. */
export const REPEAT_MONTHS = 6;
/** Amounts within this share of the usual one count as the same. */
const NEAR = 0.15;
/** At most this many are offered. */
const MOST = 6;

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** A note as a name: no tags, digits or marks, so "Netflix ডিসেম্বর ১২" and "netflix" can match. */
export function noteKey(note: string | null): string {
  return (note ?? "")
    .toLowerCase()
    .replace(/#\S+/g, " ")
    .replace(/[0-9০-৯]+/g, " ")
    .replace(/[^\p{L}\p{M}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whether a repeating entry already covers it: the same category at about the same amount. */
export function covered(r: Pick<Repeat, "category" | "amount">, recurring: { kind: string; category: string; amount: number }[]): boolean {
  return recurring.some((x) => x.kind === "expense" && x.category === r.category && Math.abs(x.amount - r.amount) <= r.amount * NEAR);
}

/**
 * The spending that comes every month, biggest first. `rows` are expenses of the last
 * REPEAT_MONTHS months; `recurring` the repeating entries there are, so what they cover is left out.
 */
export function findRepeats(rows: SpendRow[], today: string, recurring: { kind: string; category: string; amount: number }[] = []): Repeat[] {
  const groups = new Map<string, SpendRow[]>();
  for (const r of rows) {
    if (r.amount <= 0 || r.date > today || monthsBetween(r.date, today) >= REPEAT_MONTHS) continue;
    const key = `${r.category}|${noteKey(r.note) || r.sub || ""}`;
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }

  const out: Repeat[] = [];
  for (const [key, list] of groups) {
    const usual = median(list.map((r) => r.amount));
    const same = list.filter((r) => Math.abs(r.amount - usual) <= usual * NEAR).sort((a, b) => (a.date < b.date ? -1 : 1));
    const months = new Set(same.map((r) => r.date.slice(0, 7)));
    if (months.size < 3) continue;
    // Once a month or so: a bus fare paid every day is not a bill.
    if (same.length > months.size * 1.5) continue;
    const first = same[0];
    const last = same[same.length - 1];
    // Still going: seen in the last 45 days.
    if ((at(today) - at(last.date)) / DAY > 45) continue;
    // Month after month, one missed at most.
    if (monthsBetween(first.date, last.date) + 1 > months.size + 1) continue;

    const wallets = new Map<WalletId, number>();
    for (const r of same) wallets.set(r.wallet, (wallets.get(r.wallet) ?? 0) + 1);
    const wallet = [...wallets.entries()].sort((a, b) => b[1] - a[1])[0][0];

    out.push({
      key,
      category: last.category,
      sub: last.sub,
      note: last.note?.replace(/#\S+/g, "").trim() || null,
      amount: last.amount,
      day: Math.round(median(same.map((r) => Number(r.date.slice(8, 10))))),
      wallet,
      months: months.size,
      last: last.date,
      paidThisMonth: months.has(today.slice(0, 7)),
    });
  }

  return out
    .filter((r) => !covered(r, recurring))
    .sort((a, b) => b.amount - a.amount || (a.key < b.key ? -1 : 1))
    .slice(0, MOST);
}
