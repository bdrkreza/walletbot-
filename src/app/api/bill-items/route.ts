import { after, NextResponse } from "next/server";
import { recordAiTiming } from "@/lib/ai-timing";
import { guardAi } from "@/lib/ai-guard";
import { ParseError, parseBillItems, type AiTiming, type ImageType } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";

// Reading a photo takes longer than text, and a fallback may follow.
export const maxDuration = 60;

const TYPES: ImageType[] = ["image/jpeg", "image/png", "image/webp"];
/** Base64 length cap (~3 MB of image); the page shrinks photos well below this. */
const MAX_BASE64 = 4_000_000;

/** A bill's photo read line by line, for splitting it item by item (/split). Nothing is saved. */
export async function POST(request: Request) {
  const started = performance.now();
  const supabase = await createClient();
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

  let timing: AiTiming | null = null;
  const noteTiming = () => {
    const total = performance.now() - started;
    after(() => recordAiTiming(supabase, "photo", total, timing));
  };
  try {
    const bill = await parseBillItems(image, type, (x) => (timing = x));
    noteTiming();
    return NextResponse.json(bill);
  } catch (error) {
    noteTiming();
    if (error instanceof ParseError && error.code === "rate_limited") return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    if (error instanceof ParseError && error.code === "not_configured") return NextResponse.json({ error: "server_config" }, { status: 500 });
    console.error("bill items failed", error);
    return NextResponse.json({ error: "parse_failed" }, { status: 500 });
  }
}
