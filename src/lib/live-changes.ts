"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";

/**
 * Tells the screens when the account's entries or categories change somewhere else (another
 * phone, the web, a restore), while the app is open, so the copy kept on the phone fetches them at
 * once instead of when the app is next opened. One connection for the whole app, however many
 * screens listen; it closes when the last one stops. Several changes close together (an import, a
 * batch delete) come as one call. If Realtime can't be reached, nothing happens: coming back to
 * the app still fetches what changed (lib/use-local-entries).
 */
const listeners = new Set<() => void>();
let channel: Promise<RealtimeChannel | null> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function changed() {
  clearTimeout(timer);
  timer = setTimeout(() => listeners.forEach((fn) => fn()), 800);
}

async function open(user: string): Promise<RealtimeChannel | null> {
  try {
    const { createClient } = await import("./supabase/client");
    const supabase = createClient();
    // The channel needs the signed-in token, or RLS lets nothing through.
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.realtime.setAuth(data.session.access_token);
    const mine = `user_id=eq.${user}`;
    return supabase
      .channel(`live-${user}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "transactions", filter: mine }, changed)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "transactions", filter: mine }, changed)
      .on("postgres_changes", { event: "*", schema: "public", table: "categories", filter: mine }, changed)
      // A delete says only which row went, and a filter can't see it: the note of it can.
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "deleted_rows", filter: mine }, changed)
      .subscribe();
  } catch {
    return null;
  }
}

/** Calls `fn` when the account's entries or categories change; returns how to stop. */
export function onLiveChange(user: string, fn: () => void): () => void {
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
