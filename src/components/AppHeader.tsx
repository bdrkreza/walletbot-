import type { SupabaseClient } from "@supabase/supabase-js";
import { budgetStatus } from "@/lib/budget";
import { dueReminders } from "@/lib/dues";
import { todayDhaka } from "@/lib/format";
import { budgetEvent, dueEvent, lowBalanceEvent, type Notice, type NoticeEvent, type NoticeKind } from "@/lib/notifications";
import { getBudgets, getOpenDebts, getSettings, getTransactions, getWalletTotals, lowWallets, missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { displayName, userName } from "@/lib/user";
import HeaderBar from "./HeaderBar";

/** How many notifications the bell lists, newest first. */
const LIST_SIZE = 30;

/**
 * App header with the notifications behind the bell. Each time it renders (a page load, or a
 * save that refreshes the screens) it notes what now needs attention (budgets at 80% or more,
 * dues near their pay-back date, wallets under their low amount) as notifications, each event
 * once, then reads the newest with their seen/unseen state.
 */
export default async function AppHeader() {
  const supabase = await createClient();
  // The name and email are in the signed token: no round trip to Supabase Auth.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;
  const name = userName(user);
  const shown = displayName(user);

  let notices: Notice[] = [];
  let unread = 0;
  let stored = true;
  try {
    const events = await currentEvents(supabase);
    const res = await saveAndRead(supabase, typeof user?.sub === "string" ? user.sub : null, events);
    if (res) {
      ({ notices, unread } = res);
    } else {
      // The notifications migration has not run yet: show what needs attention now, unsaved.
      stored = false;
      const at = new Date().toISOString();
      notices = events.map((e) => ({ id: e.key, kind: e.kind, data: e.data, at, read: false }));
      unread = notices.length;
    }
  } catch (error) {
    console.error("header notifications failed", error);
  }

  return <HeaderBar name={shown} hasName={!!name} notices={notices} unread={unread} stored={stored} />;
}

/** What needs attention right now, as events. */
async function currentEvents(supabase: SupabaseClient): Promise<NoticeEvent[]> {
  const today = todayDhaka();
  const month = today.slice(0, 7);
  const [rows, budgets, settings, debts, wallets] = await Promise.all([
    getTransactions(supabase, month),
    getBudgets(supabase),
    getSettings(supabase),
    getOpenDebts(supabase),
    getWalletTotals(supabase),
  ]);

  const events: NoticeEvent[] = [];
  const spent = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    total += r.amount;
    const n = r.category?.name ?? "অন্যান্য";
    spent.set(n, (spent.get(n) ?? 0) + r.amount);
  }
  if (settings.monthlyBudget) {
    const s = budgetStatus(total, settings.monthlyBudget);
    if (s.level !== "ok") events.push(budgetEvent(month, null, s.level, s.pct, total, settings.monthlyBudget));
  }
  for (const [cat, budget] of Object.entries(budgets)) {
    const s = budgetStatus(spent.get(cat) ?? 0, budget);
    if (s.level !== "ok") events.push(budgetEvent(month, cat, s.level, s.pct, spent.get(cat) ?? 0, budget));
  }
  for (const d of dueReminders(debts, today)) events.push(dueEvent(d));
  for (const l of lowWallets(wallets)) events.push(lowBalanceEvent(month, l.wallet, l.balance, l.low));
  return events;
}

/** Saves new events (known ones are skipped) and reads the list; null when the table is missing. */
async function saveAndRead(
  supabase: SupabaseClient,
  userId: string | null,
  events: NoticeEvent[],
): Promise<{ notices: Notice[]; unread: number } | null> {
  if (userId && events.length) {
    const { error } = await supabase
      .from("notifications")
      .upsert(
        events.map((e) => ({ ...e, user_id: userId })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
    if (missingTable(error)) return null;
    if (error) console.error("saving notifications failed", error.message);
  }
  const [list, count] = await Promise.all([
    supabase.from("notifications").select("id, kind, data, created_at, read_at").order("created_at", { ascending: false }).limit(LIST_SIZE),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  if (missingTable(list.error)) return null;
  if (list.error) throw new Error(list.error.message);
  const notices = (list.data ?? []).map((r) => ({
    id: r.id as string,
    kind: r.kind as NoticeKind,
    data: (r.data ?? {}) as Record<string, unknown>,
    at: r.created_at as string,
    read: r.read_at !== null,
  }));
  return { notices, unread: count.count ?? notices.filter((n) => !n.read).length };
}
