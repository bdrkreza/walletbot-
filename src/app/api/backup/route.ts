import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { isBackup, makeBackup, restoreBackup } from "@/lib/backup";
import { todayDhaka } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/** Largest backup file accepted for a restore. */
const MAX_BYTES = 20 * 1024 * 1024;

/** The whole account as a JSON file to keep. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const backup = await makeBackup(supabase);
  return new NextResponse(JSON.stringify(backup), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-wallet-backup-${todayDhaka()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Adds what a backup file holds and the account does not. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let backup: unknown;
  try {
    backup = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "not_backup" }, { status: 400 });
  }
  if (!isBackup(backup)) return NextResponse.json({ error: "not_backup" }, { status: 400 });

  try {
    const added = await restoreBackup(supabase, backup);
    revalidatePath("/[lang]", "layout");
    return NextResponse.json({ added });
  } catch (error) {
    console.error("restore failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
