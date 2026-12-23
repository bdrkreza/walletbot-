/**
 * A bill split among people (/split), however it was paid and however it is shared out:
 * - who paid: the user alone, someone else, or several people, each some of it;
 * - how it is shared: equally, typed parts, by ratio (2 : 1, or a family of 3 and one of 2), or
 *   item by item off the bill, with VAT, service charge, tip and discount shared in proportion
 *   to what each had;
 * - parts may be rounded to 5 or 10 taka, the user taking what rounding leaves over;
 * - then who pays whom, in as few payments as it can (the one most behind paying the one most
 *   ahead), and of those, the user's own: money owed to them (a "lent" due) or owed by them
 *   (a "borrowed" due). Payments between two others are theirs: shown, not written down.
 * Everything is counted in whole paisa, so the parts add up to the total exactly, as the server
 * checks again (split/actions.ts).
 */

/** The user, among the people in a bill. */
export const ME = "\u0000me";
export const MAX_PEOPLE = 30;
export const MAX_ITEMS = 60;

export const SPLIT_MODES = ["equal", "custom", "ratio", "items"] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];
export const ROUND_TO = [0, 5, 10] as const;
export type RoundTo = (typeof ROUND_TO)[number];

export interface SplitItem {
  id: string;
  name: string;
  price: number;
  /** Who had it (ME or names); nobody ticked shares it among everyone. */
  who: string[];
}

export interface Extras {
  /** Percent of the items. */
  vat: number;
  service: number;
  /** Taka. */
  tip: number;
  discount: number;
}

export const NO_EXTRAS: Extras = { vat: 0, service: 0, tip: 0, discount: 0 };

const cents = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100);
const taka = (c: number) => c / 100;

/** One person however their name was typed: "Rahim" and "rahim " are the same. */
export const personKey = (name: string) => (name === ME ? ME : name.trim().replace(/\s+/g, " ").toLowerCase());

/**
 * `total` shared out by weights, in whole paisa: each gets their weight's part rounded down, and
 * the paisa left go to the biggest remainders (the first of equals first), so they add up exactly.
 */
export function allocate(total: number, weights: number[]): number[] {
  const all = cents(total);
  const w = weights.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  const sum = w.reduce((a, b) => a + b, 0);
  if (all <= 0 || sum <= 0) return w.map(() => 0);
  const exact = w.map((x) => (all * x) / sum);
  const base = exact.map(Math.floor);
  let left = all - base.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    if (w[i] > 0) {
      base[i]++;
      left--;
    }
  }
  return base.map(taka);
}

/** The bill off its items: their sum, the VAT and service charge on it, and the whole bill. */
export function itemsBill(items: SplitItem[], extras: Extras) {
  const subtotal = taka(items.reduce((a, it) => a + cents(it.price), 0));
  const vat = taka(Math.round(cents(subtotal) * (extras.vat || 0) / 100));
  const service = taka(Math.round(cents(subtotal) * (extras.service || 0) / 100));
  const total = taka(Math.max(0, cents(subtotal) + cents(vat) + cents(service) + cents(extras.tip || 0) - cents(extras.discount || 0)));
  return { subtotal, vat, service, total };
}

/**
 * Each person's part of an itemised bill (`keys` in order): what they had (an item shared among
 * those who had it, or everyone when nobody is ticked), and the extras in proportion to that.
 */
export function itemShares(keys: string[], items: SplitItem[], extras: Extras): number[] {
  const had = keys.map(() => 0);
  const index = new Map(keys.map((k, i) => [personKey(k), i]));
  for (const it of items) {
    const who = it.who.map(personKey).filter((k) => index.has(k));
    const takers = who.length ? who.map((k) => index.get(k)!) : keys.map((_, i) => i);
    const parts = allocate(it.price, takers.map(() => 1));
    takers.forEach((p, j) => (had[p] += cents(parts[j])));
  }
  const { total } = itemsBill(items, extras);
  return allocate(total, had);
}

/** One thing a person had: its name, its price and how many shared it. */
export interface HadItem {
  name: string;
  price: number;
  with: number;
}

/**
 * What `key` had of the items: those ticked for them, and those nobody was ticked for (shared by
 * everyone in `keys`). Items without a name or a price are left out.
 */
export function itemsFor(key: string, keys: string[], items: SplitItem[]): HadItem[] {
  const all = new Set(keys.map(personKey));
  const k = personKey(key);
  if (!all.has(k)) return [];
  return items
    .filter((it) => it.name.trim() && it.price > 0)
    .flatMap((it) => {
      const who = [...new Set(it.who.map(personKey).filter((w) => all.has(w)))];
      if (who.length && !who.includes(k)) return [];
      return [{ name: it.name.trim(), price: it.price, with: who.length || all.size }];
    });
}

/**
 * The items in one short line for a note, "বিরিয়ানি (ভাগে), বোরহানি", ending in "…" when it
 * would be longer than `max`. Things shared with others carry `sharedMark`.
 */
export function itemsLine(had: HadItem[], sharedMark: string, max: number): string {
  let out = "";
  for (const h of had) {
    const part = h.with > 1 ? `${h.name} ${sharedMark}` : h.name;
    const next = out ? `${out}, ${part}` : part;
    if (next.length > max) return out ? `${out}…` : `${part.slice(0, Math.max(0, max - 1))}…`;
    out = next;
  }
  return out;
}

export interface ShareInput {
  mode: SplitMode;
  /** The bill (for items: worked out from them). */
  total: number;
  /** Everyone sharing, the user first when they share in it. */
  keys: string[];
  /** custom: each one's typed part (the user's is what is left; null: not typed yet). */
  typed?: (number | null)[];
  /** ratio: each one's weight. */
  weights?: number[];
  items?: SplitItem[];
  extras?: Extras;
}

/** Everyone's part, in the order of `keys`. In custom mode the user's is the rest (below 0 when the typed come to more). */
export function shares(input: ShareInput): number[] {
  const { mode, keys } = input;
  if (keys.length === 0) return [];
  if (mode === "items") return itemShares(keys, input.items ?? [], input.extras ?? NO_EXTRAS);
  if (!(input.total > 0)) return keys.map(() => 0);
  if (mode === "equal") return allocate(input.total, keys.map(() => 1));
  if (mode === "ratio") return allocate(input.total, keys.map((_, i) => input.weights?.[i] ?? 1));
  // custom
  const out = keys.map((k, i) => (k === ME ? 0 : taka(cents(input.typed?.[i] ?? 0))));
  const me = keys.indexOf(ME);
  if (me >= 0) out[me] = taka(cents(input.total) - out.reduce((a, b) => a + cents(b), 0));
  return out;
}

/**
 * The others' parts rounded to `to` taka (5, 10), the user taking up the difference so the total
 * stays: only when the user shares in the bill, and never past what keeps everyone's part above 0.
 */
export function roundShares(keys: string[], parts: number[], to: RoundTo): number[] {
  const me = keys.indexOf(ME);
  if (!to || me < 0) return parts;
  const total = parts.reduce((a, b) => a + cents(b), 0);
  const out = parts.map((p, i) => (i === me ? p : Math.max(to, Math.round(p / to) * to)));
  out[me] = taka(total - out.reduce((a, b, i) => (i === me ? a : a + cents(b)), 0));
  return out[me] > 0 ? out : parts;
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/**
 * Who pays whom so everyone ends even (paid less their part), in whole paisa: the one most behind
 * pays the one most ahead, which keeps the payments few.
 */
export function settle(people: { key: string; share: number; paid: number }[]): Transfer[] {
  const ahead = people.map((p) => ({ key: p.key, c: cents(p.paid) - cents(p.share) })).filter((p) => p.c > 0);
  const behind = people.map((p) => ({ key: p.key, c: cents(p.share) - cents(p.paid) })).filter((p) => p.c > 0);
  const out: Transfer[] = [];
  while (ahead.length && behind.length) {
    ahead.sort((a, b) => b.c - a.c);
    behind.sort((a, b) => b.c - a.c);
    const amount = Math.min(ahead[0].c, behind[0].c);
    out.push({ from: behind[0].key, to: ahead[0].key, amount: taka(amount) });
    ahead[0].c -= amount;
    behind[0].c -= amount;
    if (ahead[0].c === 0) ahead.shift();
    if (behind[0].c === 0) behind.shift();
  }
  return out;
}

/** The user's own payments: owed to them ("lent") or owed by them ("borrowed"), by name. */
export type MyDue = { name: string; direction: "lent" | "borrowed"; amount: number };

export function myDues(transfers: Transfer[]): MyDue[] {
  return transfers.flatMap((t): MyDue[] =>
    t.to === ME ? [{ name: t.from, direction: "lent" as const, amount: t.amount }] : t.from === ME ? [{ name: t.to, direction: "borrowed" as const, amount: t.amount }] : [],
  );
}

export interface Person {
  /** ME for the user, else the name. */
  key: string;
  share: number;
  paid: number;
}

/** Why a split can't be saved as it is, or null: parts and payments each add up to the total. */
export function splitProblem(total: number, people: Person[]): "total" | "people" | "parts" | "paid" | "negative" | "nothing" | null {
  if (!(cents(total) > 0)) return "total";
  if (people.filter((p) => p.key !== ME).length === 0) return "people";
  if (people.some((p) => cents(p.share) < 0 || cents(p.paid) < 0)) return "negative";
  if (people.reduce((a, p) => a + cents(p.share), 0) !== cents(total)) return "parts";
  if (people.reduce((a, p) => a + cents(p.paid), 0) !== cents(total)) return "paid";
  const me = people.find((p) => p.key === ME);
  if (!me || (cents(me.share) === 0 && cents(me.paid) === 0)) return "nothing";
  return null;
}

/** Each other person's message: their part, what they owe and to whom, and where to send it. */
export function personLines(
  people: Person[],
  transfers: Transfer[],
  name: (key: string) => string,
): Map<string, { share: number; pays: Transfer[]; gets: Transfer[] }> {
  const out = new Map<string, { share: number; pays: Transfer[]; gets: Transfer[] }>();
  for (const p of people) {
    out.set(p.key, {
      share: p.share,
      pays: transfers.filter((t) => t.from === p.key).map((t) => ({ ...t, to: name(t.to) })),
      gets: transfers.filter((t) => t.to === p.key).map((t) => ({ ...t, from: name(t.from) })),
    });
  }
  return out;
}
