import type { Catalog } from "./categories";
import { catOf } from "./category-stats";
import type { Lang } from "./i18n";
import type { TxRow } from "./queries";

/** One category on the dashboard, over the range shown. */
export interface CatSummary {
  name: string;
  slug: string;
  color: string;
  total: number;
  count: number;
  /** Total over the same number of days just before the range. */
  prev: number;
  /** By type within the category, biggest first; "" when no type was chosen. */
  subs: { name: string; total: number }[];
  recent: { id: string; note: string | null; sub: string | null; date: string; amount: number }[];
}

/** Transactions shown in a category's sheet. */
const RECENT = 3;

/**
 * The dashboard's categories of one kind, biggest first: worked out on the server for the page,
 * and again on the phone from its own copy of the entries (lib/use-local-entries), so both say
 * the same. `rows` are the range's entries, newest first; `prevRows` the days just before.
 */
export function summarizeRows(rows: TxRow[], prevRows: TxRow[], kind: TxRow["kind"], catalog: Catalog, lang: Lang): CatSummary[] {
  const prev = new Map<string, number>();
  for (const r of prevRows) if (r.kind === kind) prev.set(catOf(r), (prev.get(catOf(r)) ?? 0) + r.amount);

  const byCat = new Map<string, TxRow[]>();
  for (const r of rows) {
    if (r.kind !== kind) continue;
    const list = byCat.get(catOf(r)) ?? [];
    list.push(r);
    byCat.set(catOf(r), list);
  }

  return [...byCat.entries()]
    .map(([name, list]): CatSummary => {
      const subs = new Map<string, number>();
      for (const r of list) {
        const sub = catalog.subName(name, r.sub, lang) ?? "";
        subs.set(sub, (subs.get(sub) ?? 0) + r.amount);
      }
      return {
        name,
        slug: catalog.slugFor(name),
        color: catalog.colorFor(name),
        total: list.reduce((s, r) => s + r.amount, 0),
        count: list.length,
        prev: prev.get(name) ?? 0,
        subs: [...subs.entries()].map(([sub, total]) => ({ name: sub, total })).sort((a, b) => b.total - a.total),
        // Rows come newest first.
        recent: list.slice(0, RECENT).map((r) => ({
          id: r.id,
          note: r.note,
          sub: catalog.subName(name, r.sub, lang),
          date: r.occurred_on,
          amount: r.amount,
        })),
      };
    })
    .sort((a, b) => b.total - a.total);
}
