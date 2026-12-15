import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Keeps a photo of the receipt with an entry, or takes it away again. The picture arrives
 * already shrunk to a JPEG by the browser; here it is checked (the entry is the caller's own,
 * it really is a JPEG, it is not too large) and put in the caller's own folder of the private
 * `receipts` bucket, under the entry's id, so a new photo replaces the old one.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** 1.5 MB of picture: far more than a shrunk receipt needs. */
const MAX_BYTES = 1_500_000;

async function owned(id: unknown) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) } as const;
  if (typeof id !== "string" || !UUID.test(id)) return { error: NextResponse.json({ error: "invalid" }, { status: 400 }) } as const;
  // Row-level security shows only the caller's own entries.
  const { data } = await supabase.from("transactions").select("id").eq("id", id).maybeSingle();
  if (!data) return { error: NextResponse.json({ error: "not_found" }, { status: 404 }) } as const;
  return { supabase, path: `${user.id}/${id}.jpg` } as const;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const found = await owned(body?.id);
  if ("error" in found) return found.error;
  const data = typeof body?.data === "string" ? body.data : "";
  if (!data || data.length > MAX_BYTES * 1.4) return NextResponse.json({ error: "too_large" }, { status: 413 });
  const bytes = Buffer.from(data, "base64");
  // A JPEG starts FF D8 FF: anything else is not a photo from this app.
  if (bytes.length > MAX_BYTES || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const { supabase, path } = found;
  const { error: upError } = await supabase.storage.from("receipts").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
  if (upError) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const { error } = await supabase.from("transactions").update({ receipt_path: path }).eq("id", body.id);
  if (error) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  revalidatePath("/[lang]/entries/edit", "page");
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => null);
  const found = await owned(body?.id);
  if ("error" in found) return found.error;
  const { supabase, path } = found;
  const { error } = await supabase.from("transactions").update({ receipt_path: null }).eq("id", body.id);
  if (error) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  await supabase.storage.from("receipts").remove([path]);
  revalidatePath("/[lang]/entries/edit", "page");
  return NextResponse.json({ ok: true });
}
