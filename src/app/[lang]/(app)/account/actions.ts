"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { isLang, LANG_COOKIE } from "@/lib/i18n";
import { actionT } from "@/lib/i18n-action";
import { AI_TIMING_DAYS, aiSpeed, type AiSpeed, type AiTimingRow } from "@/lib/ai-timing";
import { createClient } from "@/lib/supabase/server";

/** Sets the name shown in the header and the chat greeting. */
export async function updateName(name: string): Promise<{ ok: boolean; message: string }> {
  const t = await actionT();
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) return { ok: false, message: t("নাম দিন।", "Enter a name.") };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { full_name: clean } });
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  // The header reads the name from the session token, so get one that carries the new name.
  await supabase.auth.refreshSession();
  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t("নাম সেভ হয়েছে", "Name saved") };
}

/** Remembers the app's language for a year; the proxy serves every page in it. */
export async function setLanguage(lang: string): Promise<void> {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

/**
 * How fast the AI chat has answered this account lately (Account → AI-র গতি): the answers of the
 * last `AI_TIMING_DAYS` days put together, and the last few one by one. Null when they can't be
 * read (no connection, or the table's migration not run yet).
 */
export async function aiSpeedReport(): Promise<{ speed: AiSpeed; recent: AiTimingRow[] } | null> {
  const supabase = await createClient();
  const since = new Date(Date.now() - AI_TIMING_DAYS * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from("ai_timings")
    .select("at, kind, provider, total_ms, ai_ms, tries")
    .gte("at", since)
    .order("at", { ascending: false })
    .limit(1000);
  if (error || !data) return null;
  const rows = data as AiTimingRow[];
  return { speed: aiSpeed(rows), recent: rows.slice(0, 10) };
}
