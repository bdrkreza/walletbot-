import type { SupabaseClient } from "@supabase/supabase-js";
import { isAllowedAccount } from "./allowlist";
import { missingTable } from "./queries";

export type AiKind = "parse" | "receipt" | "summary";

/** Calls allowed per account, per hour and per day: far above what one person writes down. */
const LIMITS: Record<AiKind, { hour: number; day: number }> = {
  parse: { hour: 60, day: 300 },
  receipt: { hour: 15, day: 60 },
  summary: { hour: 15, day: 40 },
};

/**
 * Checked before every AI call, as each one costs money with the provider:
 * "ok" (and the call is counted), "denied" (an account the allowlist leaves out),
 * "limited" (too many calls lately) or "failed" (the check itself could not be made). Before the ai_usage table exists, calls are not capped.
 */
export async function guardAi(
  supabase: SupabaseClient,
  user: { email?: string | null },
  kind: AiKind,
): Promise<"ok" | "denied" | "limited" | "failed"> {
  if (!isAllowedAccount(user.email)) return "denied";
  // Counted and recorded in one step in the database, so parallel calls can't all slip past.
  const claim = await supabase.rpc("claim_ai_use", { p_kind: kind, p_hour: LIMITS[kind].hour, p_day: LIMITS[kind].day });
  if (!claim.error) return claim.data === true ? "ok" : "limited";
  // The function's migration has not run yet: count, then record.
  // Any other error (an expired sign-in, the database unreachable) is not "too many calls".
  if (claim.error.code !== "PGRST202" && claim.error.code !== "42883") return "failed";
  const now = Date.now();
  const since = (ms: number) => new Date(now - ms).toISOString();
  const count = (ms: number) =>
    supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("kind", kind).gte("created_at", since(ms));
  const [hour, day] = await Promise.all([count(3_600_000), count(86_400_000)]);
  if (missingTable(hour.error) || missingTable(day.error)) return "ok";
  // A count that failed is not a count of zero.
  if (hour.error || day.error) return "failed";
  if ((hour.count ?? 0) >= LIMITS[kind].hour || (day.count ?? 0) >= LIMITS[kind].day) return "limited";
  await supabase.from("ai_usage").insert({ kind });
  return "ok";
}
