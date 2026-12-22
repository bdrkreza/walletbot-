import { after, NextResponse } from "next/server";
import { recordAiTiming } from "@/lib/ai-timing";
import { guardAi } from "@/lib/ai-guard";
import { createClient } from "@/lib/supabase/server";
import { answerQuery } from "@/lib/chat-answer";
import { openDuesText, recentChat } from "@/lib/chat-context";
import { getCatalog } from "@/lib/custom-categories";
import { actionLang } from "@/lib/i18n-action";
import { tFor } from "@/lib/i18n";
import { ParseError, parseEntries, type AiTiming } from "@/lib/parse";

// A provider call can take several seconds, and a fallback may follow; don't let the platform default cut it off.
export const maxDuration = 40;

const MAX_LENGTH = 500;

function todayInDhaka() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
}

export async function POST(request: Request) {
  // The whole wait on the server, kept with the AI's part of it (Account → AI-র গতি).
  const started = performance.now();
  const supabase = await createClient();
  // Checked on this server (the project signs with an ES256 key): no trip to the auth server.
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const user = { email: typeof claims.email === "string" ? claims.email : null };

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_LENGTH) {
    return NextResponse.json({ error: "invalid_text" }, { status: 400 });
  }

  const source: "text" | "voice" = body?.source === "voice" ? "voice" : "text";

  // The last few turns (read before this message is saved, so the AI sees what came before it),
  // the categories, the language and the open dues: read while the check below runs, not after it.
  const context = Promise.all([recentChat(supabase), getCatalog(), actionLang(), openDuesText(supabase)]);
  context.catch(() => {});

  // Each call costs money with the AI provider: only allowed accounts, and only so many an hour.
  const guard = await guardAi(supabase, user, "parse");
  if (guard === "denied") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (guard === "limited") return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  if (guard === "failed") return NextResponse.json({ error: "unavailable" }, { status: 503 });

  // Noted once the answer has gone, so it never adds to the wait it measures.
  let timing: AiTiming | null = null;
  const noteTiming = () => {
    const total = performance.now() - started;
    after(() => recordAiTiming(supabase, source, total, timing));
  };

  try {
    const [recent, catalog, lang, dues] = await context;
    const result = await parseEntries(text, todayInDhaka(), catalog, lang, recent.text, dues, (t) => (timing = t));

    // A question about their own money ("আজ কত খরচ হলো?"): answered from their records, not by the AI.
    if (result.entries.length === 0 && result.query) {
      result.reply =
        (await answerQuery(supabase, result.query, lang, catalog)) ??
        tFor(lang)("এখন হিসাব খুঁজে দেখতে পারলাম না। একটু পরে আবার জিজ্ঞেস করুন।", "Couldn't look that up right now. Please ask again in a bit.");
    }

    // A correction of the card still waiting ("না, ৬০০ ছিল"): the old card is set aside and the
    // corrected one shown in its place, so the same spending is never offered twice.
    let replacedId: string | null = null;
    if (result.replaces && result.entries.length > 0 && recent.pendingId) {
      const { data: gone } = await supabase
        .from("chat_messages")
        .update({ status: "cancelled" })
        .eq("id", recent.pendingId)
        // Saved meanwhile: it stays saved, and the new card is just a new card.
        .eq("status", "pending")
        .select("id");
      if (gone?.length) replacedId = recent.pendingId;
    }

    // Persist the exchange so the chat survives a reload. If this fails the chat still
    // works for this session, so don't fail the request.
    let messageId: string | null = null;
    const { data: saved, error: saveError } = await supabase
      .from("chat_messages")
      .insert([
        { kind: "user", text, source },
        { kind: "bot", text: result.reply },
        ...(result.entries.length > 0
          ? [
              {
                kind: "entries",
                entries: result.entries,
                raw_text: text,
                source,
                status: "pending",
              },
            ]
          : []),
      ])
      .select("id, kind");
    if (saveError) {
      console.error("chat history save failed", saveError.message);
    } else {
      messageId = saved?.find((r) => r.kind === "entries")?.id ?? null;
    }

    noteTiming();
    return NextResponse.json({ ...result, messageId, replacedId });
  } catch (error) {
    noteTiming();
    if (error instanceof ParseError && error.code === "rate_limited") {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
    if (error instanceof ParseError && error.code === "not_configured") {
      console.error("No AI key set: add GROQ_API_KEY or GEMINI_API_KEY to .env.local");
      return NextResponse.json({ error: "server_config" }, { status: 500 });
    }
    console.error("parse failed", error);
    return NextResponse.json({ error: "parse_failed" }, { status: 500 });
  }
}
