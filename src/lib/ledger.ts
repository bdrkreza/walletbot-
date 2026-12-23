/**
 * The family's shared ledger (/family): what each member paid for the household in a month, the
 * share of each when it is split equally, and who should pay whom to even it out. Pure, so the
 * screen and the tests work it out the same way.
 */

/** Members a ledger may have, and ledgers a person may be in. */
export const MAX_MEMBERS = 6;
export const MAX_LEDGERS = 5;
/** Hours an invite code works for. */
export const INVITE_HOURS = 48;

export interface LedgerMember {
  user: string;
  name: string;
  owner: boolean;
}

export interface LedgerEntry {
  id: string;
  ledger: string;
  /** Who wrote it (and paid it). */
  user: string;
  amount: number;
  category: string;
  note: string;
  date: string;
}

const paisa = (n: number) => Math.round(n * 100) / 100;

export interface LedgerMonth {
  total: number;
  /** Each member's equal share. */
  share: number;
  /** Per person who is a member or paid: what they paid, and where it leaves them (above 0: owed). */
  people: { user: string; paid: number; balance: number }[];
  /** Who pays whom, fewest payments first: each from someone behind to someone ahead. */
  settle: { from: string; to: string; amount: number }[];
}

/**
 * A month's figures: what everyone paid, the equal share (split among today's members, and anyone
 * who paid but has left), and the payments that even it out.
 */
export function ledgerMonth(entries: LedgerEntry[], members: LedgerMember[], month: string): LedgerMonth {
  const paid = new Map<string, number>(members.map((m) => [m.user, 0]));
  for (const e of entries) if (e.date.startsWith(month)) paid.set(e.user, (paid.get(e.user) ?? 0) + e.amount);
  const total = paisa([...paid.values()].reduce((s, n) => s + n, 0));
  const count = paid.size || 1;
  const share = paisa(total / count);
  const people = [...paid].map(([user, p]) => ({ user, paid: paisa(p), balance: paisa(p - total / count) })).sort((a, b) => b.paid - a.paid);
  return { total, share, people, settle: evenOut(people) };
}

/**
 * Who pays whom so everyone ends even: each person's balance (above 0: owed to them, below:
 * they owe). Greedy, the one most behind paying the one most ahead, which keeps the payments few.
 * Used by the shared ledger and by a trip's split (lib/trip.ts).
 */
export function evenOut(people: { user: string; balance: number }[]): { from: string; to: string; amount: number }[] {
  const ahead = people.filter((p) => p.balance > 0.5).map((p) => ({ ...p }));
  const behind = people.filter((p) => p.balance < -0.5).map((p) => ({ ...p, balance: -p.balance }));
  const settle: { from: string; to: string; amount: number }[] = [];
  while (ahead.length && behind.length) {
    ahead.sort((a, b) => b.balance - a.balance);
    behind.sort((a, b) => b.balance - a.balance);
    const to = ahead[0];
    const from = behind[0];
    const amount = Math.min(to.balance, from.balance);
    settle.push({ from: from.user, to: to.user, amount: Math.round(amount) });
    to.balance -= amount;
    from.balance -= amount;
    if (to.balance <= 0.5) ahead.shift();
    if (from.balance <= 0.5) behind.shift();
  }
  return settle.filter((s) => s.amount > 0);
}

/** What was spent in each category in a month, most first. */
export function ledgerCategories(entries: LedgerEntry[], month: string): { category: string; amount: number }[] {
  const sums = new Map<string, number>();
  for (const e of entries) if (e.date.startsWith(month)) sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
  return [...sums].map(([category, amount]) => ({ category, amount: paisa(amount) })).sort((a, b) => b.amount - a.amount);
}

/** An invite code as typed: letters and digits only, upper case ("abcd 1234" is "ABCD1234"). */
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
