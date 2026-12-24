/**
 * The account's entries and categories kept on the phone (RxDB over IndexedDB), so Home can open
 * from the phone at once, with or without a connection. Browser only, and loaded on demand
 * (`import("@/lib/local-db")`), so RxDB never slows the first screen.
 *
 * It is a copy, not the source: every change still goes to the server through the Server Actions,
 * which check it, and the copy then fetches what changed (`syncLocal`): rows changed since it last
 * looked (`updated_at`, kept by a database trigger) and rows deleted since (`deleted_rows`). The
 * copy can always be thrown away and fetched again, which is what happens when its shape changes
 * (`VERSION`), when it has not synced for TOMBSTONE_DAYS, and on logging out (lib/local-db-wipe).
 */
import { createRxDatabase, type RxCollection, type RxDatabase, type RxJsonSchema } from "rxdb";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";
import { combineLatest } from "rxjs";
import type { TxRow } from "./queries";
import { createClient } from "./supabase/client";
import { TOMBSTONE_DAYS } from "./sync-config";
import { isWallet } from "./wallets";
import { wipeLocalCopies } from "./local-db-wipe";

/** Raise when a collection's shape changes: the old copy is thrown away and fetched again. */
const VERSION = 2;
/** Rows asked for at a time. */
const PAGE = 1000;
/**
 * Each sync starts a little before the last change it saw: a change made in a transaction that
 * started earlier but finished later carries the earlier time, and would otherwise be skipped.
 * Rows fetched twice are simply written twice.
 */
const OVERLAP_MS = 2 * 60 * 1000;

interface TxDoc {
  id: string;
  kind: "expense" | "income";
  amount: number;
  note: string | null;
  source: "text" | "voice";
  occurred_on: string;
  created_at: string;
  wallet: string;
  sub: string | null;
  category_id: string | null;
  /** The shop it was bought at (/shops), since VERSION 2. */
  shop: string | null;
  updated_at: string;
}

interface CatDoc {
  id: string;
  name: string;
  color: string;
  kind: string;
  updated_at: string;
}

/** How far this copy has got: the last change seen, and when it last synced in full. */
interface MetaDoc {
  id: string;
  at: string;
  synced: number;
}

const str = (maxLength: number) => ({ type: "string", maxLength }) as const;
const maybeStr = { type: ["string", "null"] } as const;

const txSchema: RxJsonSchema<TxDoc> = {
  version: 0,
  primaryKey: "id",
  type: "object",
  properties: {
    id: str(36),
    kind: str(7),
    amount: { type: "number" },
    note: maybeStr,
    source: str(5),
    occurred_on: str(10),
    created_at: str(40),
    wallet: str(10),
    sub: maybeStr,
    category_id: maybeStr,
    shop: maybeStr,
    updated_at: str(40),
  },
  required: ["id", "kind", "amount", "occurred_on", "created_at", "wallet", "updated_at"],
  indexes: [["occurred_on", "created_at"]],
};

const catSchema: RxJsonSchema<CatDoc> = {
  version: 0,
  primaryKey: "id",
  type: "object",
  properties: { id: str(36), name: { type: "string" }, color: { type: "string" }, kind: { type: "string" }, updated_at: str(40) },
  required: ["id", "name", "color", "kind", "updated_at"],
};

const metaSchema: RxJsonSchema<MetaDoc> = {
  version: 0,
  primaryKey: "id",
  type: "object",
  properties: { id: str(20), at: { type: "string" }, synced: { type: "number" } },
  required: ["id", "at", "synced"],
};

type Collections = { tx: RxCollection<TxDoc>; cats: RxCollection<CatDoc>; meta: RxCollection<MetaDoc> };
export type LocalDb = RxDatabase<Collections>;

/** One copy per account on the phone; the name carries the shape's version. */
export const localDbName = (user: string) => `wallet-v${VERSION}-${user.toLowerCase()}`;

let opened: { user: string; db: Promise<LocalDb> } | null = null;

/** The signed-in account's copy, opened once per page; other accounts' copies are deleted. */
export function openLocal(user: string): Promise<LocalDb> {
  if (opened?.user === user) return opened.db;
  const name = localDbName(user);
  const db = (async () => {
    await wipeLocalCopies(name);
    const db = await createRxDatabase<Collections>({
      name,
      storage: getRxStorageDexie(),
      // Two tabs share one copy, and a remount (hot reload) gets the same one back.
      multiInstance: true,
      closeDuplicates: true,
    });
    await db.addCollections({ tx: { schema: txSchema }, cats: { schema: catSchema }, meta: { schema: metaSchema } });
    return db;
  })();
  opened = { user, db };
  db.catch(() => {
    if (opened?.db === db) opened = null;
  });
  return db;
}

/** True once this copy has synced at least once: it can then be shown without asking the server. */
export async function hasSynced(db: LocalDb): Promise<boolean> {
  return !!(await db.meta.findOne("sync").exec());
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toTxDoc = (r: any): TxDoc => ({
  id: r.id,
  kind: r.kind === "income" ? "income" : "expense",
  amount: Number(r.amount),
  note: r.note ?? null,
  source: r.source === "voice" ? "voice" : "text",
  occurred_on: r.occurred_on,
  created_at: r.created_at,
  wallet: isWallet(r.wallet) ? r.wallet : "cash",
  sub: typeof r.subcategory === "string" ? r.subcategory : null,
  category_id: r.category_id ?? null,
  shop: typeof r.shop === "string" ? r.shop : null,
  updated_at: r.updated_at,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toCatDoc = (r: any): CatDoc => ({ id: r.id, name: r.name, color: r.color, kind: r.kind, updated_at: r.updated_at });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TABLES: Record<"categories" | "transactions", { cols: string; doc: (r: any) => TxDoc | CatDoc }> = {
  categories: { cols: "id, name, color, kind, updated_at", doc: toCatDoc },
  transactions: { cols: "id, kind, amount, note, source, occurred_on, created_at, wallet, subcategory, category_id, updated_at, shop", doc: toTxDoc },
};

/** A time from the server, quoted for a PostgREST filter (it holds ":" and "+"). */
const q = (v: string) => `"${v}"`;

let syncing: Promise<boolean> | null = null;

/**
 * Fetches what changed on the server since the last sync into the copy. Resolves true when the
 * copy is now as the server has it, false when it could not (no connection, not signed in, the
 * migration not run yet). Calls made while one is running share it.
 */
export function syncLocal(db: LocalDb): Promise<boolean> {
  syncing ??= runSync(db)
    .catch(() => false)
    .finally(() => {
      syncing = null;
    });
  return syncing;
}

async function runSync(db: LocalDb): Promise<boolean> {
  const supabase = createClient();
  const meta = await db.meta.findOne("sync").exec();
  let last: string | null = meta?.at ?? null;
  // Too long away: deletions older than TOMBSTONE_DAYS are no longer noted, so start over.
  if (last && Date.now() - (meta?.synced ?? 0) > TOMBSTONE_DAYS * 86_400_000) {
    await Promise.all([db.tx.find().remove(), db.cats.find().remove()]);
    last = null;
  }
  const since = last ? new Date(Date.parse(last) - OVERLAP_MS).toISOString() : null;
  let newest = last ?? "";

  // Categories first, so every entry's category is there when the entries arrive.
  for (const table of ["categories", "transactions"] as const) {
    const { doc } = TABLES[table];
    let { cols } = TABLES[table];
    const target = table === "categories" ? db.cats : db.tx;
    // Pages in (updated_at, id) order: the next page starts strictly after the last row.
    let after: { at: string; id: string } | null = null;
    for (;;) {
      let query = supabase.from(table).select(cols).order("updated_at").order("id").limit(PAGE);
      if (after) query = query.or(`updated_at.gt.${q(after.at)},and(updated_at.eq.${q(after.at)},id.gt.${after.id})`);
      else if (since) query = query.gte("updated_at", since);
      const { data, error } = await query;
      // The shop's column not made yet (its migration): fetched without it.
      if (table === "transactions" && cols.includes("shop") && /shop/.test(error?.message ?? "") && (error?.code === "42703" || error?.code === "PGRST204")) {
        cols = cols.replace(", shop", "");
        continue;
      }
      if (error) return false;
      const rows = (data ?? []) as unknown as { id: string; updated_at: string }[];
      if (rows.length) {
        // Only rows that changed: the overlap fetches the last minutes again on every sync, and
        // writing those back unchanged told every screen watching the copy to draw itself again.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const coll = target as RxCollection<any>;
        const had = await coll.findByIds(rows.map((r) => r.id)).exec();
        const changed = rows.filter((r) => had.get(r.id)?.updated_at !== r.updated_at);
        if (changed.length) await coll.bulkUpsert(changed.map((r) => doc(r)));
        const end = rows[rows.length - 1];
        after = { at: end.updated_at, id: end.id };
        if (Date.parse(end.updated_at) > Date.parse(newest || "1970-01-01")) newest = end.updated_at;
      }
      if (rows.length < PAGE) break;
    }
  }

  // Rows deleted since: removed from the copy too. Not needed on a first, full copy.
  if (since) {
    let after: { at: string; id: number } | null = null;
    for (;;) {
      let query = supabase.from("deleted_rows").select("id, table_name, row_id, deleted_at").order("deleted_at").order("id").limit(PAGE);
      if (after) query = query.or(`deleted_at.gt.${q(after.at)},and(deleted_at.eq.${q(after.at)},id.gt.${after.id})`);
      else query = query.gte("deleted_at", since);
      const { data, error } = await query;
      if (error) return false;
      const rows = (data ?? []) as { id: number; table_name: string; row_id: string; deleted_at: string }[];
      const gone = (name: string) => rows.filter((r) => r.table_name === name).map((r) => r.row_id);
      // Ids the copy never had are simply reported back as not found.
      if (gone("transactions").length) await db.tx.bulkRemove(gone("transactions"));
      if (gone("categories").length) await db.cats.bulkRemove(gone("categories"));
      if (rows.length) after = { at: rows[rows.length - 1].deleted_at, id: rows[rows.length - 1].id };
      if (rows.length < PAGE) break;
    }
  }

  await db.meta.upsert({ id: "sync", at: newest || new Date(0).toISOString(), synced: Date.now() });
  return true;
}

/**
 * A month's entries from the copy, as Home shows them (newest day first), and again whenever the
 * copy changes. `from` and `to` are dates, `to` not included. Returns the way to stop.
 */
export function watchEntries(db: LocalDb, from: string, to: string, onRows: (rows: TxRow[]) => void): () => void {
  const sub = combineLatest([
    db.tx.find({ selector: { occurred_on: { $gte: from, $lt: to } }, sort: [{ occurred_on: "desc" }, { created_at: "desc" }] }).$,
    db.cats.find().$,
  ]).subscribe(([txs, cats]) => {
    const byId = new Map(cats.map((c) => [c.id, c]));
    onRows(
      txs.map((d) => {
        const cat = d.category_id ? byId.get(d.category_id) : undefined;
        return {
          id: d.id,
          kind: d.kind,
          amount: d.amount,
          note: d.note ?? null,
          source: d.source,
          occurred_on: d.occurred_on,
          wallet: isWallet(d.wallet) ? d.wallet : "cash",
          sub: d.sub ?? null,
          category: cat ? { name: cat.name, color: cat.color } : null,
          shop: d.shop ?? null,
          updated_at: d.updated_at,
        };
      }),
    );
  });
  return () => sub.unsubscribe();
}
