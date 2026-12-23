/**
 * Counting the cash in hand note by note and setting it against what the app thinks the cash
 * wallet holds: matched, short (spent and not written down) or over (money in not written down).
 * Pure, so the sheet and the tests work it out the same way.
 */

/** Bangladesh's notes in use, largest first. Coins and anything else go in as loose change. */
export const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5, 2] as const;
/** Most of one note counted (a bundle is 100). */
export const MAX_COUNT = 9999;

export type Counts = Partial<Record<number, number>>;

/** What the notes and the loose change come to. A count that doesn't read right counts as none. */
export function countTotal(counts: Counts, loose = 0): number {
  let sum = 0;
  for (const note of NOTES) {
    const n = Math.trunc(Number(counts[note] ?? 0));
    if (n > 0 && n <= MAX_COUNT) sum += note * n;
  }
  const l = Number(loose);
  if (Number.isFinite(l) && l > 0) sum += l;
  return Math.round(sum * 100) / 100;
}

export interface CashGap {
  state: "match" | "short" | "over";
  /** How far apart, always 0 or more. */
  gap: number;
}

/** Under one taka apart counts as matched: paisa are not worth an entry. */
export function cashGap(counted: number, app: number): CashGap {
  const d = Math.round((counted - app) * 100) / 100;
  if (Math.abs(d) < 1) return { state: "match", gap: 0 };
  return d < 0 ? { state: "short", gap: -d } : { state: "over", gap: d };
}

/** The entry that makes the books match: what's missing was spent; what's extra came in. */
export function fixEntry(g: CashGap): { kind: "expense" | "income"; amount: number; category: string } | null {
  if (g.state === "match") return null;
  return g.state === "short" ? { kind: "expense", amount: g.gap, category: "অন্যান্য" } : { kind: "income", amount: g.gap, category: "অন্যান্য আয়" };
}
