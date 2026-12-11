import { NextResponse } from "next/server";
import { isLang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";

const text = (value: unknown, max: number) => typeof value === "string" && value.length > 0 && value.length <= max;

/** Saves this phone's push subscription for the nightly reminder. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const sub = body?.subscription;
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!text(endpoint, 1000) || !String(endpoint).startsWith("https://") || !text(p256dh, 200) || !text(auth, 100)) {
    return NextResponse.json({ error: "bad subscription" }, { status: 400 });
  }
  const lang = isLang(body?.lang) ? body.lang : "bn";

  // One phone, one row: a phone that signs in to another account moves its subscription over.
  // The row may belong to that other account, which this user can't touch under RLS, so a database
  // function does the move (holding the phone's endpoint and keys is the proof it is this phone).
  let { error } = await supabase.rpc("claim_push_subscription", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_lang: lang });
  if (error && (error.code === "PGRST202" || error.code === "42883")) {
    // The function's migration has not run yet: the old way, for this user's own rows.
    await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
    ({ error } = await supabase.from("push_subscriptions").insert({ user_id: user.id, endpoint, p256dh, auth, lang }));
  }
  if (error) return NextResponse.json({ error: "could not save" }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Stops the nightly reminder on this phone. */
export async function DELETE(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!text(body?.endpoint, 1000)) return NextResponse.json({ error: "bad endpoint" }, { status: 400 });
  await supabase.from("push_subscriptions").delete().eq("endpoint", body.endpoint);
  return NextResponse.json({ ok: true });
}
