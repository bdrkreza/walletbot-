import { NextResponse } from "next/server";
import { guardAi } from "@/lib/ai-guard";
import { catOf } from "@/lib/category-stats";
import { todayDhaka } from "@/lib/format";
import { actionLang } from "@/lib/i18n-action";
import { makeInsight } from "@/lib/insight-make";
import { weekOf } from "@/lib/insights";
import { getSettings, getTransactionsBetween } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

// The AI may take a few seconds, and the figures alone follow if it fails.
export const maxDuration = 30;

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * This week's advice, made once a week (Home asks for it when it has none): kept in `insights`,
 * so opening Home again shows it without asking anew. Written by the AI when the account may ask
 * it (guardAi), else from the figures alone. `{ lines: [] }` when there is too little to say.
 */
export async function POST() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const lang = await actionLang();
  const today = todayDhaka();
  const week = weekOf(today);
  const { data: kept, error: keptError } = await supabase.from("insights").select("lang, lines").eq("week", week).maybeSingle();
  if (keptError) return NextResponse.json({ week, lines: [] });
  if (kept && kept.lang === lang) return NextResponse.json({ week, lines: kept.lines });

  const [rows, settings] = await Promise.all([getTransactionsBetween(supabase, addDays(today, -59), addDays(today, 1)), getSettings(supabase)]);
  const spend = rows.filter((r) => r.kind === "expense").map((r) => ({ amount: r.amount, date: r.occurred_on, category: catOf(r) }));
  const guard = await guardAi(supabase, { email: typeof claims.email === "string" ? claims.email : null }, "summary");
  const made = await makeInsight(spend, today, settings.monthlyBudget, lang, guard === "ok");
  if (!made) return NextResponse.json({ week, lines: [] });

  const { error } = await supabase
    .from("insights")
    .upsert({ user_id: claims.sub, week, lang, lines: made.lines, facts: made.facts, by_ai: made.byAi }, { onConflict: "user_id,week" });
  if (error) console.error("insight not kept", error.message);
  return NextResponse.json({ week, lines: made.lines });
}
