import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiFailure, AiTiming } from "./parse";

/**
 * How long the AI chat takes to answer, kept so it can be looked at later (Account → AI-র গতি):
 * each message's whole wait on the server, the part spent asking the AI, the provider that
 * answered, and those that failed before it and why. Only the account's own answers, kept
 * `AI_TIMING_DAYS` (the nightly cron clears older ones).
 */
export const AI_TIMING_DAYS = 30;

/** What was sent: typed, spoken, or a photo of a receipt. */
export type AiAsk = "text" | "voice" | "photo";

export interface AiTimingRow {
  at: string;
  kind: AiAsk;
  provider: string | null;
  /** From the request reaching the server to the answer leaving it. */
  total_ms: number;
  /** Of that, asking the AI (every provider tried). */
  ai_ms: number;
  tries: AiTiming["tries"];
}

/**
 * Notes one answer's times, after the answer has gone (called inside `after`): never slows
 * the chat, and a failure here (the table's migration not run yet, say) is only logged.
 */
export async function recordAiTiming(supabase: SupabaseClient, kind: AiAsk, totalMs: number, timing: AiTiming | null) {
  if (!timing) return;
  const { error } = await supabase.from("ai_timings").insert({
    kind,
    provider: timing.provider,
    total_ms: Math.max(0, Math.round(totalMs)),
    ai_ms: Math.max(0, Math.round(timing.ms)),
    tries: timing.tries.slice(0, 5),
  });
  if (error) console.error("ai timing not saved", error.message);
}

/** The middle value, and the one 9 in 10 are under: what is usual, and what a slow one is. */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
}

export interface ProviderSpeed {
  provider: string;
  /** Answers this provider gave. */
  answered: number;
  /** Its own time on those, middle and slow (9 in 10 faster). */
  median: number;
  p90: number;
  /** Times it was asked and gave no answer, by why. */
  failed: Partial<Record<AiFailure, number>>;
}

export interface AiSpeed {
  count: number;
  /** Messages no provider answered. */
  unanswered: number;
  /** The whole wait on the server, middle and slow. */
  total: { median: number; p90: number };
  /** Of the whole wait, the part that was not the AI: reading the account, saving the chat. */
  overhead: number;
  providers: ProviderSpeed[];
}

/** The answers' times put together: what is usual, what is slow, and who answers how fast. */
export function aiSpeed(rows: AiTimingRow[]): AiSpeed {
  const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
  const totals = sorted(rows.map((r) => r.total_ms));
  const overheads = sorted(rows.map((r) => Math.max(0, r.total_ms - r.ai_ms)));
  const byName = new Map<string, { times: number[]; failed: Partial<Record<AiFailure, number>> }>();
  for (const r of rows) {
    for (const t of r.tries) {
      const p = byName.get(t.name) ?? { times: [], failed: {} };
      if (t.error) p.failed[t.error] = (p.failed[t.error] ?? 0) + 1;
      else p.times.push(t.ms);
      byName.set(t.name, p);
    }
  }
  const providers = [...byName.entries()]
    .map(([provider, p]) => {
      const times = sorted(p.times);
      return { provider, answered: times.length, median: percentile(times, 0.5), p90: percentile(times, 0.9), failed: p.failed };
    })
    .sort((a, b) => b.answered - a.answered || a.provider.localeCompare(b.provider));
  return {
    count: rows.length,
    unanswered: rows.filter((r) => !r.provider).length,
    total: { median: percentile(totals, 0.5), p90: percentile(totals, 0.9) },
    overhead: percentile(overheads, 0.5),
    providers,
  };
}
