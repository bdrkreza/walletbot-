"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";

/**
 * Tells the app when the account's data changes somewhere else (another phone, the web, a
 * restore) while it is open, so it shows at once instead of when the app is next opened: the
 * entries kept on the phone fetch what changed (lib/use-local-entries), and the figures the server
 * works out (wallets, dues, budgets, ...) are asked for again (components/LiveRefresh). One
 * connection for the whole app, however many listen; it closes when the last one stops. Several
 * changes close together (an import, a batch delete) come as one call. If Realtime can't be
 * reached, nothing happens: coming back to the app still fetches what changed.
 */

/** What changed: `entries` when entries or categories did (the phone's copy needs them). */
export type LiveChange = { entries: boolean };

const listeners = new Set<(change: LiveChange) => void>();
let channel: Promise<RealtimeChannel | null> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let entries = false;

/** Kept on the phone (lib/local-db); a change to anything else only needs the server's figures. */
const ENTRY_TABLES = new Set(["transactions", "categories"]);

/** Tables heard besides entries and categories (supabase/migrations/*_live_everything.sql). */
const OTHER_TABLES = ["debts", "transfers", "wallet_balances", "user_settings", "recurring", "installments", "goals", "assets", "event_budgets"];

function changed(entryChange: boolean) {
  entries ||= entryChange;
  clearTimeout(timer);
  timer = setTimeout(() => {
    const change = { entries };
    entries = false;
    listeners.forEach((fn) => fn(change));
  }, 800);
}

async function open(user: string): Promise<RealtimeChannel | null> {
  try {
    const { createClient } = await import("./supabase/client");
    const supabase = createClient();
    // The channel needs the signed-in token, or RLS lets nothing through.
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.realtime.setAuth(data.session.access_token);
    const mine = `user_id=eq.${user}`;
    let ch = supabase.channel(`live-${user}`);
    // Inserts and updates only: a delete can't be filtered to the account, so it is heard through
    // its note in deleted_rows instead.
    for (const table of [...ENTRY_TABLES, ...OTHER_TABLES]) {
      const entry = ENTRY_TABLES.has(table);
      ch = ch
        .on("postgres_changes", { event: "INSERT", schema: "public", table, filter: mine }, () => changed(entry))
        .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter: mine }, () => changed(entry));
    }
    ch = ch.on("postgres_changes", { event: "INSERT", schema: "public", table: "deleted_rows", filter: mine }, (p) =>
      changed(ENTRY_TABLES.has(String((p.new as { table_name?: string }).table_name))),
    );
    return ch.subscribe();
  } catch {
    return null;
  }
}

/** Calls `fn` when the account's data changes elsewhere; returns how to stop. */
export function onLiveChange(user: string, fn: (change: LiveChange) => void): () => void {
  listeners.add(fn);
  channel ??= open(user);
  return () => {
    listeners.delete(fn);
    if (listeners.size) return;
    clearTimeout(timer);
    const closing = channel;
    channel = null;
    void closing?.then((c) => c?.unsubscribe());
  };
}
