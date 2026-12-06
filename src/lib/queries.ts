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
  category: { name: string; color: string } | null;
}

const TX_COLS = "id, kind, amount, note, source, occurred_on, created_at, categories(name, color)";

/** True when the wallet column is missing because its migration has not run yet. */
export const missingWallet = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "42703" || error.code === "PGRST204") && /wallet/.test(error.message ?? "");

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
    category: r.categories as { name: string; color: string } | null,
  };
}

export interface DebtRow {
  id: string;
  person: string;
  direction: "lent" | "borrowed";
  amount: number;
  note: string | null;
  occurred_on: string;
}

export async function getTransactions(
  supabase: SupabaseClient,
  month: string,
): Promise<TxRow[]> {
  return getTransactionsBetween(supabase, ...monthRange(month));
}

/** Transactions with from <= occurred_on < to, newest first. */
export async function getTransactionsBetween(
  supabase: SupabaseClient,
  from: string,
  to: string,
): Promise<TxRow[]> {
  const run = (cols: string) =>
    supabase
      .from("transactions")
      .select(cols)
      .gte("occurred_on", from)
      .lt("occurred_on", to)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false });

  let { data, error } = await run(`${TX_COLS}, wallet`);
  if (missingWallet(error)) ({ data, error } = await run(TX_COLS));
  if (error) throw new Error(error.message);
  return (data ?? []).map(toTx);
}

export async function getTransaction(
  supabase: SupabaseClient,
  id: string,
): Promise<TxRow | null> {
  const run = (cols: string) => supabase.from("transactions").select(cols).eq("id", id).maybeSingle();
  let { data, error } = await run(`${TX_COLS}, wallet`);
  if (missingWallet(error)) ({ data, error } = await run(TX_COLS));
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
  const { data, error } = await supabase
    .from("debts")
    .select("id, person, direction, amount, note, occurred_on")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return {
    id: data.id as string,
    person: data.person as string,
    direction: data.direction as DebtRow["direction"],
    amount: Number(data.amount),
    note: data.note as string | null,
    occurred_on: data.occurred_on as string,
  };
}

/** Debts marked settled ("মিটেছে"), newest first, so they can be reopened. */
export async function getSettledDebts(
  supabase: SupabaseClient,
  limit = 20,
): Promise<DebtRow[]> {
  const { data, error } = await supabase
    .from("debts")
    .select("id, person, direction, amount, note, occurred_on")
    .eq("settled", true)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);

  return (data ?? []).map((d) => ({
    id: d.id as string,
    person: d.person as string,
    direction: d.direction as DebtRow["direction"],
    amount: Number(d.amount),
    note: d.note as string | null,
    occurred_on: d.occurred_on as string,
  }));
}

export async function getOpenDebts(supabase: SupabaseClient): Promise<DebtRow[]> {
  const { data, error } = await supabase
    .from("debts")
    .select("id, person, direction, amount, note, occurred_on")
    .eq("settled", false)
    .order("occurred_on", { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((d) => ({
    id: d.id as string,
    person: d.person as string,
    direction: d.direction as DebtRow["direction"],
    amount: Number(d.amount),
    note: d.note as string | null,
    occurred_on: d.occurred_on as string,
  }));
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
    if (error.code === "42P01" || error.code === "PGRST205") return { ...NO_SETTINGS, missing: true };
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
