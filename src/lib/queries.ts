import type { SupabaseClient } from "@supabase/supabase-js";
import { monthRange } from "./format";
import type { ParsedEntry } from "./parse";
import { isWallet, type WalletId } from "./wallets";

export interface HistoryMsg {
  id: string;
  kind: "user" | "bot" | "entries";
  text: string | null;
  entries: ParsedEntry[] | null;
  rawText: string | null;
  source: "text" | "voice";
  status: "pending" | "saved" | "cancelled" | null;
  at: string; // created_at, ISO timestamp
}

/** Most recent chat messages, oldest first. */
export async function getChatHistory(
  supabase: SupabaseClient,
  limit = 60,
): Promise<HistoryMsg[]> {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, kind, text, entries, raw_text, source, status, created_at")
    .order("seq", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);

  return (data ?? [])
    .reverse()
    .map((r) => ({
      id: r.id as string,
      kind: r.kind as HistoryMsg["kind"],
      text: r.text as string | null,
      entries: r.entries as ParsedEntry[] | null,
      rawText: r.raw_text as string | null,
      source: r.source as HistoryMsg["source"],
      status: r.status as HistoryMsg["status"],
      at: r.created_at as string,
    }));
}

export interface TxRow {
  id: string;
  kind: "expense" | "income";
  amount: number;
  note: string | null;
  source: "text" | "voice";
  occurred_on: string;
  wallet: WalletId;
  /** The type within the category (see lib/categories), when one was chosen. */
  sub: string | null;
  category: { name: string; color: string } | null;
  /** The shop or place an expense was bought at (/shops); missing where it isn't known. */
  shop?: string | null;
  /**
   * When the row last changed on the server (kept by a trigger). A change made without a
   * connection carries it, so it is made only if nobody changed the row meanwhile.
   */
  updated_at?: string;
}

const TX_COLS = "id, kind, amount, note, source, occurred_on, created_at, categories(name, color)";

type DbError = { code?: string; message?: string } | null;

/** True when a column is missing because its migration has not run yet. */
export const missingColumn = (error: DbError, column: string) =>
  !!error && (error.code === "42703" || error.code === "PGRST204") && (error.message ?? "").includes(column);

export const missingWallet = (error: DbError) => missingColumn(error, "wallet");

/** Transaction columns added by later migrations; reads and writes work without them. */
export const OPTIONAL_COLS = ["wallet", "subcategory", "updated_at", "shop"];

/** Runs a transaction select, dropping optional columns the database does not have yet. */
async function selectTx<R extends { error: DbError }>(run: (cols: string) => PromiseLike<R>): Promise<R> {
  let optional = OPTIONAL_COLS;
  for (;;) {
    const res = await run([TX_COLS, ...optional].join(", "));
    const missing = optional.find((c) => missingColumn(res.error, c));
    if (!missing) return res;
    optional = optional.filter((c) => c !== missing);
  }
}

/** Runs a transaction insert or update, dropping optional columns the database does not have yet. */
export async function writeTx<R extends { error: DbError }>(
  values: Record<string, unknown>,
  run: (values: Record<string, unknown>) => PromiseLike<R>,
): Promise<R> {
  let v = values;
  for (;;) {
    const res = await run(v);
    const missing = OPTIONAL_COLS.find((c) => c in v && missingColumn(res.error, c));
    if (!missing) return res;
    v = Object.fromEntries(Object.entries(v).filter(([k]) => k !== missing));
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toTx(r: any): TxRow {
  return {
    id: r.id as string,
    kind: r.kind as TxRow["kind"],
    amount: Number(r.amount),
    note: r.note as string | null,
    source: r.source as TxRow["source"],
    occurred_on: r.occurred_on as string,
    wallet: isWallet(r.wallet) ? r.wallet : "cash",
    sub: typeof r.subcategory === "string" ? r.subcategory : null,
    category: r.categories as { name: string; color: string } | null,
    ...(r.shop !== undefined ? { shop: (r.shop as string | null) ?? null } : {}),
    updated_at: typeof r.updated_at === "string" ? r.updated_at : undefined,
  };
}

export interface DebtRow {
  id: string;
  person: string;
  direction: "lent" | "borrowed";
  amount: number;
  note: string | null;
  occurred_on: string;
  /** When it is to be paid back, if a date was given. */
  due_on: string | null;
  /** The wallet the money left (lent) or came into (borrowed); null when no wallet was touched. */
  wallet: WalletId | null;
  /** Once settled: the wallet the money came back into or was paid from. */
  settled_wallet: WalletId | null;
  /** Once settled: the day it was (Dhaka time), when known. */
  settled_on?: string | null;
  /** Shared by the pieces of a due paid back in parts: the id of the due they were cut from. */
  part_of: string | null;
  /** When it last changed, as the server has it: a change made offline is sent with it (lib/offline-queue). */
  updated_at?: string;
}

const DEBT_COLS = "id, person, direction, amount, note, occurred_on";
/** Debt columns added by later migrations; reads work without them. */
// "settled_wallet" before "wallet": an error naming the first also contains the second.
const DEBT_OPTIONAL = ["settled_at", "due_on", "settled_wallet", "wallet", "part_of", "updated_at"];

/** Runs a debts select with the later columns, dropping any whose migration has not run yet. */
async function selectDebts<R extends { error: DbError }>(run: (cols: string) => PromiseLike<R>): Promise<R> {
  let optional = DEBT_OPTIONAL;
  for (;;) {
    const res = await run([DEBT_COLS, ...optional].join(", "));
    const missing = optional.find((c) => missingColumn(res.error, c));
    if (!missing) return res;
    optional = optional.filter((c) => c !== missing);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toDebt = (d: any): DebtRow => ({
  id: d.id as string,
  person: d.person as string,
  direction: d.direction as DebtRow["direction"],
  amount: Number(d.amount),
  note: d.note as string | null,
  occurred_on: d.occurred_on as string,
  due_on: typeof d.due_on === "string" ? d.due_on : null,
  wallet: isWallet(d.wallet) ? d.wallet : null,
  settled_wallet: isWallet(d.settled_wallet) ? d.settled_wallet : null,
  part_of: typeof d.part_of === "string" ? d.part_of : null,
  ...(typeof d.settled_at === "string" ? { settled_on: dhakaDay(d.settled_at) } : {}),
  ...(typeof d.updated_at === "string" ? { updated_at: d.updated_at } : {}),
});

export async function getTransactions(
  supabase: SupabaseClient,
  month: string,
): Promise<TxRow[]> {
  return getTransactionsBetween(supabase, ...monthRange(month));
}

/** Rows the API returns at most per request. */
const PAGE_SIZE = 1000;

/**
 * Transactions with from <= occurred_on < to, newest first: all of them, page by page.
 * `tagged`: only expenses whose note has a #tag (a trip's, /trip).
 */
export async function getTransactionsBetween(
  supabase: SupabaseClient,
  from: string,
  to: string,
  tagged = false,
): Promise<TxRow[]> {
  const out: TxRow[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const run = (cols: string) => {
      const q = supabase.from("transactions").select(cols).gte("occurred_on", from).lt("occurred_on", to);
      return (tagged ? q.eq("kind", "expense").like("note", "%#%") : q)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(start, start + PAGE_SIZE - 1);
    };

    const { data, error } = await selectTx(run);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []).map(toTx));
    if (!data || data.length < PAGE_SIZE) return out;
  }
}

export async function getTransaction(
  supabase: SupabaseClient,
  id: string,
): Promise<TxRow | null> {
  const run = (cols: string) => supabase.from("transactions").select(cols).eq("id", id).maybeSingle();
  const { data, error } = await selectTx(run);
  if (error) throw new Error(error.message);
  return data ? toTx(data) : null;
}

/** Monthly budget per expense category name; categories without a budget are absent. */
export async function getBudgets(
  supabase: SupabaseClient,
): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("categories")
    .select("name, monthly_budget")
    .eq("kind", "expense")
    .not("monthly_budget", "is", null);

  if (error) throw new Error(error.message);

  const out: Record<string, number> = {};
  for (const c of data ?? []) out[c.name as string] = Number(c.monthly_budget);
  return out;
}

export async function getDebt(
  supabase: SupabaseClient,
  id: string,
): Promise<DebtRow | null> {
  const { data, error } = await selectDebts((cols) => supabase.from("debts").select(cols).eq("id", id).maybeSingle());
  if (error) throw new Error(error.message);
  return data ? toDebt(data) : null;
}

/** Debts marked settled ("মিটেছে"), newest first, so they can be reopened. */
export async function getSettledDebts(
  supabase: SupabaseClient,
  limit = 20,
): Promise<DebtRow[]> {
  const { data, error } = await selectDebts((cols) =>
    supabase
      .from("debts")
      .select(cols)
      .eq("settled", true)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit),
  );
  if (error) throw new Error(error.message);
  return (data ?? []).map(toDebt);
}

export async function getOpenDebts(supabase: SupabaseClient): Promise<DebtRow[]> {
  const { data, error } = await selectDebts((cols) =>
    supabase.from("debts").select(cols).eq("settled", false).order("occurred_on", { ascending: false }),
  );
  if (error) throw new Error(error.message);
  return (data ?? []).map(toDebt);
}

/** True when a table is missing because its migration has not run yet. */
export const missingTable = (error: DbError) => !!error && (error.code === "42P01" || error.code === "PGRST205");

export interface TransferRow {
  id: string;
  from: WalletId;
  to: WalletId;
  amount: number;
  fee: number;
  note: string | null;
  occurred_on: string;
  /** When it last changed, as the server has it: a delete made offline is sent with it. */
  updated_at?: string;
}

/** A due's money moving in (+) or out (-) of a wallet on a day (YYYY-MM-DD, Dhaka). */
export interface DebtMove {
  date: string;
  wallet: WalletId;
  amount: number;
}

/** Dhaka's calendar day of a timestamp. */
const dhakaDay = (at: string) => new Date(new Date(at).getTime() + 6 * 3600_000).toISOString().slice(0, 10);

/**
 * Wallet money moved by dues with from <= day < to: a due's own day (lent out, borrowed in) and
 * the day it was settled (lent back in, borrowed paid out). Empty before the migration has run.
 */
export async function getDebtMovesBetween(supabase: SupabaseClient, from: string, to: string): Promise<DebtMove[]> {
  const [made, settled] = await Promise.all([
    supabase
      .from("debts")
      .select("direction, amount, wallet, occurred_on")
      .not("wallet", "is", null)
      .gte("occurred_on", from)
      .lt("occurred_on", to)
      .limit(5000),
    supabase
      .from("debts")
      .select("direction, amount, settled_wallet, settled_at")
      .eq("settled", true)
      .not("settled_wallet", "is", null)
      .gte("settled_at", `${from}T00:00:00+06:00`)
      .lt("settled_at", `${to}T00:00:00+06:00`)
      .limit(5000),
  ]);
  const error = made.error ?? settled.error;
  if (error) {
    if (missingColumn(error, "wallet") || missingColumn(error, "settled_")) return [];
    throw new Error(error.message);
  }
  const out: DebtMove[] = [];
  for (const d of made.data ?? []) {
    if (isWallet(d.wallet)) out.push({ date: d.occurred_on as string, wallet: d.wallet, amount: d.direction === "borrowed" ? Number(d.amount) : -Number(d.amount) });
  }
  for (const d of settled.data ?? []) {
    if (isWallet(d.settled_wallet) && typeof d.settled_at === "string") {
      out.push({ date: dhakaDay(d.settled_at), wallet: d.settled_wallet, amount: d.direction === "lent" ? Number(d.amount) : -Number(d.amount) });
    }
  }
  return out;
}

/** Transfers between wallets with from <= occurred_on < to, newest first. */
export async function getTransfersBetween(
  supabase: SupabaseClient,
  from: string,
  to: string,
): Promise<TransferRow[]> {
  // Page by page, like transactions: one request returns at most PAGE_SIZE rows.
  const data: Record<string, unknown>[] = [];
  // updated_at only once its migration has run.
  let cols = "id, from_wallet, to_wallet, amount, fee, note, occurred_on, updated_at";
  for (let start = 0; ; start += PAGE_SIZE) {
    const page = await supabase
      .from("transfers")
      .select(cols)
      .gte("occurred_on", from)
      .lt("occurred_on", to)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(start, start + PAGE_SIZE - 1);
    if (missingColumn(page.error, "updated_at")) {
      cols = cols.replace(", updated_at", "");
      start -= PAGE_SIZE;
      continue;
    }
    if (page.error) {
      if (missingTable(page.error)) return [];
      throw new Error(page.error.message);
    }
    data.push(...((page.data ?? []) as unknown as Record<string, unknown>[]));
    if (!page.data || page.data.length < PAGE_SIZE) break;
  }
  return data.map((r) => ({
    id: r.id as string,
    from: isWallet(r.from_wallet) ? r.from_wallet : "cash",
    to: isWallet(r.to_wallet) ? r.to_wallet : "cash",
    amount: Number(r.amount),
    fee: Number(r.fee),
    note: r.note as string | null,
    occurred_on: r.occurred_on as string,
    ...(typeof r.updated_at === "string" ? { updated_at: r.updated_at } : {}),
  }));
}

/** Real balances of the wallets the user tracks (set on the home page); untracked ones are left out. */
export type WalletTotals = Partial<Record<WalletId, number>>;

export interface WalletState {
  totals: WalletTotals;
  /** Per tracked wallet: warn when its balance drops below this. */
  lows: WalletTotals;
}

export const NO_WALLET_STATE: WalletState = { totals: {}, lows: {} };

export async function getWalletTotals(supabase: SupabaseClient): Promise<WalletState> {
  const { data, error } = await supabase.rpc("wallet_totals");
  if (error) {
    // The wallet_balances migration has not run yet: nothing is tracked.
    if (missingTable(error) || error.code === "PGRST202" || error.code === "42883") return NO_WALLET_STATE;
    throw new Error(error.message);
  }
  const out: WalletState = { totals: {}, lows: {} };
  for (const r of (data ?? []) as { wallet: string; balance: number | string; low_at?: number | string | null }[]) {
    if (!isWallet(r.wallet)) continue;
    out.totals[r.wallet] = Number(r.balance);
    if (r.low_at !== null && r.low_at !== undefined) out.lows[r.wallet] = Number(r.low_at);
  }
  return out;
}

/** Tracked wallets now under their warning amount, with what they hold. */
export function lowWallets({ totals, lows }: WalletState): { wallet: WalletId; balance: number; low: number }[] {
  const out: { wallet: WalletId; balance: number; low: number }[] = [];
  for (const [w, low] of Object.entries(lows) as [WalletId, number][]) {
    const balance = totals[w];
    if (balance !== undefined && balance < low) out.push({ wallet: w, balance, low });
  }
  return out;
}

export interface UserSettings {
  monthlyBudget: number | null;
  salaryAmount: number | null;
  salaryDay: number | null;
  salaryLastMonth: string | null;
  /** True when the user_settings migration has not been applied yet. */
  missing: boolean;
}

const NO_SETTINGS: UserSettings = {
  monthlyBudget: null,
  salaryAmount: null,
  salaryDay: null,
  salaryLastMonth: null,
  missing: false,
};

export async function getSettings(supabase: SupabaseClient): Promise<UserSettings> {
  const { data, error } = await supabase
    .from("user_settings")
    .select("monthly_budget, salary_amount, salary_day, salary_last_month")
    .maybeSingle();

  if (error) {
    // Table not created yet: the rest of the app keeps working without these settings.
    if (missingTable(error)) return { ...NO_SETTINGS, missing: true };
    throw new Error(error.message);
  }
  if (!data) return NO_SETTINGS;

  return {
    monthlyBudget: data.monthly_budget === null ? null : Number(data.monthly_budget),
    salaryAmount: data.salary_amount === null ? null : Number(data.salary_amount),
    salaryDay: data.salary_day === null ? null : Number(data.salary_day),
    salaryLastMonth: (data.salary_last_month as string | null) ?? null,
    missing: false,
  };
}
