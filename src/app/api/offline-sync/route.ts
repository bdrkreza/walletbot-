import { NextResponse } from "next/server";
import { deleteTx, saveEntry, type EntryInput } from "@/app/[lang]/(app)/entry-actions";
import { saveTransfer, type TransferInput } from "@/app/[lang]/(app)/transfer-actions";
import { bn } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { createClient } from "@/lib/supabase/server";

/** More than anyone writes offline; the rest go on the next try. */
const MAX_ITEMS = 50;

/**
 * Entries saved offline, sent by the service worker (public/sw.js) when the connection comes back
 * while the app is closed: the same as the app sends itself (components/OfflineSync), through the
 * same Server Actions, so each is checked here exactly as one sent from the app.
 *
 * Oldest first, and only items made in the signed-in account. Each item's id becomes the row's id,
 * so one sent again (by the app too) saves once. One refused for what it holds (its category
 * deleted since, say) is passed over and stays waiting: the app, when it next sends, shows it to be
 * written again. It stops at the first that may save on another try, so the order holds.
 *
 * Answers { sent: ids saved, stopped: "retry" | null, message: in the user's language }.
 */
export async function POST(request: Request) {
  // Only the app's own pages may send here: a JSON body (which another site can't post without
  // asking first) from this very address.
  const origin = request.headers.get("origin");
  if (!request.headers.get("content-type")?.startsWith("application/json") || (origin && origin !== new URL(request.url).origin)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const items: unknown[] = Array.isArray(body?.items) ? body.items.slice(0, MAX_ITEMS) : [];

  const sent: string[] = [];
  let stopped: "retry" | null = null;
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as { id?: unknown; owner?: unknown; kind?: unknown; input?: unknown; base?: unknown };
    // A change to a saved entry carries when the phone last saw it: made only if nobody changed it since.
    const base = typeof item.base === "string" ? item.base : undefined;
    // Another account's entries (an earlier sign-in on this phone) are never saved here.
    if (typeof item.id !== "string" || item.owner !== user.id || !item.input || typeof item.input !== "object") continue;
    let res;
    try {
      if (item.kind === "entry") {
        const input = item.input as EntryInput;
        // An edit only with the time the phone saw the entry at; anything else is a new entry.
        res = await saveEntry(input.id && base ? { ...input, clientId: item.id, base } : { ...input, id: undefined, clientId: item.id });
      } else if (item.kind === "delete") {
        const id = (item.input as { id?: unknown }).id;
        if (typeof id !== "string" || !base) continue;
        res = await deleteTx(id, base);
      } else if (item.kind === "transfer") {
        res = await saveTransfer({ ...(item.input as TransferInput), clientId: item.id });
      } else {
        continue;
      }
    } catch {
      stopped = "retry";
      break;
    }
    if (res.ok) {
      sent.push(item.id);
    } else if (res.retry) {
      stopped = "retry";
      break;
    }
  }

  const t = await actionT();
  const n = sent.length;
  const message = n ? t(`অফলাইনের ${bn(n)}টি হিসাব সেভ হয়েছে`, `${n} offline ${n === 1 ? "entry" : "entries"} saved`) : "";
  return NextResponse.json({ sent, stopped, message });
}
