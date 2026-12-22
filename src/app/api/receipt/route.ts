import { after, NextResponse } from "next/server";
import { recordAiTiming } from "@/lib/ai-timing";
import { getCatalog } from "@/lib/custom-categories";
import { todayDhaka } from "@/lib/format";
import { actionLang } from "@/lib/i18n-action";
import { tFor } from "@/lib/i18n";
import { ParseError, parseReceipt, type AiTiming, type ImageType } from "@/lib/parse";
import { guardAi } from "@/lib/ai-guard";
import { createClient } from "@/lib/supabase/server";

// Reading a photo takes longer than text, and a fallback may follow.
export const maxDuration = 60;

const TYPES: ImageType[] = ["image/jpeg", "image/png", "image/webp"];
/** Base64 length cap (~3 MB of image); the page shrinks photos well below this. */
const MAX_BASE64 = 4_000_000;

/** A photo of a receipt, bill or payment screenshot, turned into entries to confirm, like /api/parse. */
export async function POST(request: Request) {
  // The whole wait on the server, kept with the AI's part of it (Account → AI-র গতি).
  const started = performance.now();
  const supabase = await createClient();
  // Checked on this server (the project signs with an ES256 key): no trip to the auth server.
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = { email: typeof claims.email === "string" ? claims.email : null };

  const body = await request.json().catch(() => null);
  const image = typeof body?.image === "string" ? body.image : "";
  const type = TYPES.find((x) => x === body?.type);
  if (!type || !image || image.length > MAX_BASE64 || !/^[A-Za-z0-9+/]+=*$/.test(image)) {
    return NextResponse.json({ error: "invalid_image" }, { status: 400 });
  }

  // Each call costs money with the AI provider: only allowed accounts, and only so many an hour.
  const guard = await guardAi(supabase, user, "receipt");
  if (guard === "denied") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (guard === "limited") return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  if (guard === "failed") return NextResponse.json({ error: "unavailable" }, { status: 503 });

  const lang = await actionLang();
  const t = tFor(lang);
  // Noted once the answer has gone, so it never adds to the wait it measures.
  let timing: AiTiming | null = null;
  const noteTiming = () => {
    const total = performance.now() - started;
    after(() => recordAiTiming(supabase, "photo", total, timing));
  };
  try {
    const result = await parseReceipt(image, type, todayDhaka(), await getCatalog(), lang, (x) => (timing = x));
    const label = t("📷 রসিদের ছবি", "📷 Receipt photo");

    let messageId: string | null = null;
    const { data: saved, error: saveError } = await supabase
      .from("chat_messages")
      .insert([
        { kind: "user", text: label },
        { kind: "bot", text: result.reply },
        ...(result.entries.length > 0 ? [{ kind: "entries", entries: result.entries, raw_text: label, status: "pending" }] : []),
      ])
      .select("id, kind");
    if (saveError) console.error("chat history save failed", saveError.message);
    else messageId = saved?.find((r) => r.kind === "entries")?.id ?? null;

    noteTiming();
    return NextResponse.json({ ...result, messageId });
  } catch (error) {
    noteTiming();
    if (error instanceof ParseError && error.code === "rate_limited") return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    if (error instanceof ParseError && error.code === "not_configured") {
      console.error("No vision-capable AI key: add GEMINI_API_KEY or ANTHROPIC_API_KEY");
      return NextResponse.json({ error: "server_config" }, { status: 500 });
    }
    console.error("receipt failed", error);
    return NextResponse.json({ error: "parse_failed" }, { status: 500 });
  }
}
