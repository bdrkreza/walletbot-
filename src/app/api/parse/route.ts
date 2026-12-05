import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { parseEntries } from "@/lib/parse";

// The Claude call can take several seconds; don't let the platform default cut it off.
export const maxDuration = 30;

const MAX_LENGTH = 500;

function todayInDhaka() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_LENGTH) {
    return NextResponse.json({ error: "invalid_text" }, { status: 400 });
  }

  const source: "text" | "voice" = body?.source === "voice" ? "voice" : "text";

  try {
    const result = await parseEntries(text, todayInDhaka());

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

    return NextResponse.json({ ...result, messageId });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("Anthropic auth failed: check ANTHROPIC_API_KEY");
      return NextResponse.json({ error: "server_config" }, { status: 500 });
    }
    console.error("parse failed", error);
    return NextResponse.json({ error: "parse_failed" }, { status: 500 });
  }
}
