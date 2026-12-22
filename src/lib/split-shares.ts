/**
 * A bill split between the user and others (/split): everyone's part, in whole paisa, so the parts
 * add up to the total exactly, as the server checks (`splitBill` in split/actions.ts).
 */

/** A typed part in whole paisa, as the server counts it, so the parts add up the same on both sides. */
export const toPaisa = (x: number | null) => (x !== null && Number.isFinite(x) ? Math.round(x * 100) / 100 : 0);

/** Equal parts in whole paisa; the paisa left over go to the first parts, so they add up exactly. */
export function equalParts(total: number, n: number): number[] {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, i) => (base + (i < cents - base * n ? 1 : 0)) / 100);
}

/**
 * Everyone's part: the user's own (`mine`, 0 when they paid for the others only) and each other
 * person's, in the order given. Equal parts share the total out, the user's first; typed parts
 * leave the user what the others' don't cover, which is below 0 when they come to more than the total.
 */
export function splitShares(
  total: number | null,
  count: number,
  opts: { meIn: boolean; equal: boolean; typed?: (number | null)[] },
): { mine: number; others: number[] } {
  if (total === null || !Number.isFinite(total) || total <= 0 || count === 0) return { mine: 0, others: Array.from({ length: count }, () => 0) };
  if (opts.equal) {
    const parts = equalParts(total, count + (opts.meIn ? 1 : 0));
    return opts.meIn ? { mine: parts[0], others: parts.slice(1) } : { mine: 0, others: parts };
  }
  const others = Array.from({ length: count }, (_, i) => toPaisa(opts.typed?.[i] ?? null));
  const rest = Math.round((total - others.reduce((s, x) => s + x, 0)) * 100) / 100;
  return { mine: rest, others };
}

/** Whether the parts come to the total to the paisa: what the server asks before it saves a split. */
export function addsUp(total: number, mine: number, others: number[]): boolean {
  const cents = (n: number) => Math.round(n * 100);
  return cents(mine) + others.reduce((s, x) => s + cents(x), 0) === cents(total);
}
