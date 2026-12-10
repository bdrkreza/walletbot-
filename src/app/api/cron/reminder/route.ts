import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import webpush from "web-push";
import { todayDhaka } from "@/lib/format";

/**
 * The nightly reminder (Vercel Cron, 22:00 Dhaka): a push to every phone whose owner has written
 * nothing down today. Runs with the service role, so only Vercel Cron, holding CRON_SECRET, may call it.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!url || !serviceKey || !publicKey || !privateKey) {
    return NextResponse.json({ error: "push is not set up" }, { status: 500 });
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://bdwallet.vercel.app", publicKey, privateKey);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: subs, error } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth, lang");
  if (error) return NextResponse.json({ error: "could not read subscriptions" }, { status: 500 });
  if (!subs?.length) return NextResponse.json({ sent: 0 });

  // Who already wrote something down today (Dhaka day): they need no nudge.
  const since = `${todayDhaka()}T00:00:00+06:00`;
  const users = [...new Set(subs.map((s) => s.user_id))];
  const { data: wrote } = await admin.from("transactions").select("user_id").in("user_id", users).gte("created_at", since);
  const done = new Set((wrote ?? []).map((r) => r.user_id));

  let sent = 0;
  const gone: string[] = [];
  await Promise.all(
    subs
      .filter((s) => !done.has(s.user_id))
      .map(async (s) => {
        const en = s.lang === "en";
        const payload = JSON.stringify({
          title: en ? "Anything spent today?" : "আজ কোনো খরচ হয়েছে?",
          body: en ? "Nothing written down yet today. Add it before you forget." : "আজ এখনো কিছু লেখা হয়নি। ভুলে যাওয়ার আগে লিখে রাখুন।",
          url: "/",
          tag: "daily-reminder",
        });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 6 });
          sent++;
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      }),
  );
  if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
  return NextResponse.json({ sent, skipped: subs.length - sent - gone.length, removed: gone.length });
}
