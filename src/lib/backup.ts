import type { SupabaseClient } from "@supabase/supabase-js";
import { missingColumn } from "./queries";

/**
 * A full backup of one account: every table the user's money lives in, as JSON. Restoring adds
 * what the account does not have yet. A row counts as already there when it has the same creation
 * time and amount (or name), so restoring the same file twice changes nothing. Rows get new ids,
 * and categories are matched by name, so a backup can be restored into another account too.
 * Chat history is not included.
 */

export const BACKUP_APP = "walletbot";
export const BACKUP_VERSION = 1;

const COLUMNS = {
  categories: "id, name, kind, color, monthly_budget, custom, icon, group_id, subs, hidden, created_at",
  transactions: "id, category_id, kind, amount, note, source, raw_text, occurred_on, created_at, wallet, subcategory",
  debts: "id, person, direction, amount, note, settled, occurred_on, created_at, due_on, wallet, settled_wallet, settled_at, part_of",
  transfers: "id, from_wallet, to_wallet, amount, fee, fee_tx_id, note, occurred_on, created_at",
  recurring: "id, kind, amount, category, subcategory, wallet, note, day, last_month, active, created_at",
  goals: "id, name, target, saved, deadline, color, created_at",
  assets: "id, name, kind, amount, vori, metal, created_at",
  notes: "id, title, body, folder, done_at, deleted_at, created_at, updated_at",
  user_settings: "monthly_budget, salary_amount, salary_day, salary_last_month",
  wallet_balances: "wallet, amount, set_at, low_at",
} as const;

type Table = keyof typeof COLUMNS;
type Row = Record<string, unknown>;

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exported_at: string;
  data: Partial<Record<Table, Row[]>>;
}

const PAGE = 1000;
/** Most rows read from one table of a backup file. */
const MAX_ROWS = 100_000;

/**
 * Every row of a table the user can see, page by page (the API returns at most 1000 at once).
 * Pages need a stable order: by creation time then id, or by id alone; null only for the
 * one-row-per-wallet tables, which never fill a page.
 */
async function readAll(supabase: SupabaseClient, table: string, columns: string, order: "created_at" | "id" | null = "id"): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(columns);
    if (order === "created_at") q = q.order("created_at", { ascending: true });
    if (order) q = q.order("id", { ascending: true });
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) {
      // A table whose migration has not run yet is simply empty.
      if (error.code === "42P01" || error.code === "PGRST205") return out;
      // A column whose migration has not run yet is left out of the backup.
      // Longest name first, so "settled_wallet" is not taken for "wallet".
      const missing = columns
        .split(", ")
        .sort((a, b) => b.length - a.length)
        .find((c) => c !== "id" && missingColumn(error, c));
      if (missing && from === 0) return readAll(supabase, table, columns.split(", ").filter((c) => c !== missing).join(", "), order);
      throw new Error(`${table}: ${error.message}`);
    }
    out.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < PAGE) return out;
  }
}

export async function makeBackup(supabase: SupabaseClient): Promise<Backup> {
  const data: Backup["data"] = {};
  for (const table of Object.keys(COLUMNS) as Table[]) {
    const ordered = table !== "user_settings" && table !== "wallet_balances";
    data[table] = await readAll(supabase, table, COLUMNS[table], ordered ? "created_at" : null);
  }
  return { app: BACKUP_APP, version: BACKUP_VERSION, exported_at: new Date().toISOString(), data };
}

export function isBackup(v: unknown): v is Backup {
  const b = v as Backup | null;
  return !!b && b.app === BACKUP_APP && b.version === BACKUP_VERSION && typeof b.data === "object" && b.data !== null;
}

/** The columns of a table that a restore writes: everything but the id. */
function pick(row: Row, table: Table, skip: string[] = ["id"]): Row {
  const out: Row = {};
  for (const col of COLUMNS[table].split(", ")) if (!skip.includes(col) && col in row) out[col] = row[col];
  return out;
}

const time = (v: unknown) => (typeof v === "string" ? Date.parse(v) : NaN);
const rowsOf = (b: Backup, table: Table): Row[] => (Array.isArray(b.data[table]) ? b.data[table]!.slice(0, MAX_ROWS) : []).filter((r) => r && typeof r === "object");

async function insertAll(supabase: SupabaseClient, table: string, rows: Row[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from(table).insert(rows.slice(i, i + 500));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

export type RestoreCounts = Partial<Record<Table, number>>;

export async function restoreBackup(supabase: SupabaseClient, backup: Backup): Promise<RestoreCounts> {
  const added: RestoreCounts = {};

  // Categories, matched by name; the backup's category ids are mapped to this account's.
  const haveCats = await readAll(supabase, "categories", "id, name");
  const catNames = new Set(haveCats.map((c) => c.name));
  const newCats = rowsOf(backup, "categories").filter((c) => typeof c.name === "string" && !catNames.has(c.name));
  await insertAll(supabase, "categories", newCats.map((c) => pick(c, "categories")));
  added.categories = newCats.length;
  const catId = new Map((await readAll(supabase, "categories", "id, name")).map((c) => [c.name, c.id]));
  const oldCatName = new Map(rowsOf(backup, "categories").map((c) => [c.id, c.name]));

  // Entries; their new ids are made here so transfers can point at their charge.
  const txKey = (r: Row) => `${time(r.created_at)}|${Number(r.amount)}|${r.kind}`;
  const haveTx = new Map((await readAll(supabase, "transactions", "id, created_at, amount, kind")).map((r) => [txKey(r), r.id]));
  const txId = new Map<unknown, unknown>();
  const newTx: Row[] = [];
  for (const r of rowsOf(backup, "transactions")) {
    const same = haveTx.get(txKey(r));
    if (same) {
      txId.set(r.id, same);
      continue;
    }
    const id = crypto.randomUUID();
    txId.set(r.id, id);
    haveTx.set(txKey(r), id);
    newTx.push({ ...pick(r, "transactions"), id, category_id: catId.get(oldCatName.get(r.category_id)) ?? null });
  }
  await insertAll(supabase, "transactions", newTx);
  added.transactions = newTx.length;

  // The other dated tables: skipped when a row with the same key is already there.
  const simple: [Table, string, (r: Row) => string, (r: Row) => Row][] = [
    ["debts", "created_at, amount, person", (r) => `${time(r.created_at)}|${Number(r.amount)}|${r.person}`, (r) => pick(r, "debts")],
    [
      "transfers",
      "created_at, amount, from_wallet, to_wallet",
      (r) => `${time(r.created_at)}|${Number(r.amount)}|${r.from_wallet}|${r.to_wallet}`,
      (r) => ({ ...pick(r, "transfers"), fee_tx_id: txId.get(r.fee_tx_id) ?? null }),
    ],
    ["recurring", "created_at, amount, category", (r) => `${time(r.created_at)}|${Number(r.amount)}|${r.category}`, (r) => pick(r, "recurring")],
    ["goals", "created_at, name", (r) => `${time(r.created_at)}|${r.name}`, (r) => pick(r, "goals")],
    ["assets", "created_at, name", (r) => `${time(r.created_at)}|${r.name}`, (r) => pick(r, "assets")],
    ["notes", "created_at, title", (r) => `${time(r.created_at)}|${r.title}`, (r) => pick(r, "notes")],
  ];
  for (const [table, keyCols, key, shape] of simple) {
    const have = new Set((await readAll(supabase, table, keyCols)).map(key));
    const fresh = rowsOf(backup, table).filter((r) => {
      const k = key(r);
      if (have.has(k)) return false;
      have.add(k);
      return true;
    });
    await insertAll(supabase, table, fresh.map(shape));
    added[table] = fresh.length;
  }

  // Settings and wallet balances only where the account has none yet.
  const settings = rowsOf(backup, "user_settings")[0];
  if (settings && (await readAll(supabase, "user_settings", "user_id", null)).length === 0) {
    await insertAll(supabase, "user_settings", [pick(settings, "user_settings", [])]);
    added.user_settings = 1;
  }
  const haveWallets = new Set((await readAll(supabase, "wallet_balances", "wallet", null)).map((w) => w.wallet));
  const wallets = rowsOf(backup, "wallet_balances").filter((w) => !haveWallets.has(w.wallet));
  await insertAll(supabase, "wallet_balances", wallets.map((w) => pick(w, "wallet_balances", [])));
  added.wallet_balances = wallets.length;

  return added;
}
