import type { TxRow } from "./queries";

/** What a screen draws from an entry: two rows alike in all of it look the same on screen. */
function sig(r: TxRow): string {
  return [r.kind, r.amount, r.note ?? "", r.source, r.occurred_on, r.wallet, r.sub ?? "", r.category?.name ?? "", r.category?.color ?? "", r.shop ?? ""].join("\u0001");
}

/**
 * Whether two lists hold the same entries with the same values, in any order. The copy kept on the
 * phone and the server's rows are compared with it, so a screen isn't drawn again for a copy that
 * says just what was already on it (lib/use-local-entries).
 */
export function sameRows(a: readonly TxRow[], b: readonly TxRow[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  const seen = new Map<string, string>();
  for (const r of a) seen.set(r.id, sig(r));
  if (seen.size !== a.length) return false;
  for (const r of b) if (seen.get(r.id) !== sig(r)) return false;
  return true;
}
