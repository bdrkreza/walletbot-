import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import webpush from "web-push";
import { monthEnd, monthLabel, taka, todayDhaka } from "@/lib/format";
import { isAllowedAccount } from "@/lib/allowlist";
import { monthEvent, reminderEvent } from "@/lib/notifications";
import { isPushEndpoint } from "@/lib/push-hosts";

/**
 * The nightly reminder (Vercel Cron, 22:00 Dhaka): a push to every phone whose owner has written
 * nothing down today. Runs with the service role, so only Vercel Cron, holding CRON_SECRET, may call it.
 * The reminder also goes into each of those users' notifications (the header's bell), and
 * notifications older than NOTICE_DAYS are cleared out.
 */
/** Days a notification is kept. */
const NOTICE_DAYS = 90;
/** Pushes sent at the same time. */
const SEND_AT_ONCE = 20;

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

  // Old notifications go; an error here (say, the table not made yet) must not stop the push.
  await admin
    .from("notifications")
    .delete()
    .lt("created_at", new Date(Date.now() - NOTICE_DAYS * 86_400_000).toISOString())
    .then(({ error: e }) => e && console.error("clearing old notifications failed", e.message));
  await admin
    .from("ai_usage")
    .delete()
    .lt("created_at", new Date(Date.now() - 2 * 86_400_000).toISOString())
    .then(({ error: e }) => e && console.error("clearing old AI usage failed", e.message));

  const { data: all, error } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth, lang");
  if (error) return NextResponse.json({ error: "could not read subscriptions" }, { status: 500 });
  // Only the browsers' push services, and only accounts the allowlist lets in.
  const allowed = await allowedUsers(admin, [...new Set((all ?? []).map((s) => s.user_id as string))]);
  const subs = (all ?? []).filter((s) => isPushEndpoint(s.endpoint) && allowed.has(s.user_id));
  if (!subs.length) return NextResponse.json({ sent: 0 });

  // Who already wrote something down today (Dhaka day): they need no nudge. If this can't be
  // read, nobody is nudged, rather than everybody.
  const since = `${todayDhaka()}T00:00:00+06:00`;
  const users = [...new Set(subs.map((s) => s.user_id))];
  const { data: wrote, error: wroteError } = await admin.from("transactions").select("user_id").in("user_id", users).gte("created_at", since);
  if (wroteError) return NextResponse.json({ error: "could not read today's entries" }, { status: 500 });
  const done = new Set((wrote ?? []).map((r) => r.user_id));

  // The same reminder, once per user, in the bell's list.
  const nudged = users.filter((u) => !done.has(u));
  if (nudged.length) {
    const event = reminderEvent(todayDhaka());
    const { error: e } = await admin
      .from("notifications")
      .upsert(
        nudged.map((user_id) => ({ ...event, user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
    if (e) console.error("saving reminder notifications failed", e.message);
  }

  let sent = 0;
  const gone: string[] = [];

  // On a month's last night, everyone who wrote anything in it gets the month in one line: what
  // came in, what went out, what is left. It goes to the bell too. A failure here only skips it.
  const today = todayDhaka();
  const month = today.slice(0, 7);
  if (today === monthEnd(month)) {
    const { data: txs, error: txError } = await admin.from("transactions").select("user_id, kind, amount").in("user_id", users).gte("occurred_on", `${month}-01`).lte("occurred_on", today).limit(50_000);
    if (txError) console.error("reading the month's entries failed", txError.message);
    const sums = new Map<string, { income: number; expense: number }>();
    for (const r of txs ?? []) {
      const s = sums.get(r.user_id) ?? { income: 0, expense: 0 };
      s[r.kind === "income" ? "income" : "expense"] += Number(r.amount);
      sums.set(r.user_id, s);
    }
    if (sums.size) {
      const { error: e } = await admin.from("notifications").upsert(
        [...sums].map(([user_id, s]) => ({ ...monthEvent(month, s.income, s.expense), user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
      if (e) console.error("saving month notifications failed", e.message);
    }
    await inBatches(
      subs.filter((s) => sums.has(s.user_id)),
      SEND_AT_ONCE,
      async (s) => {
        const lang = s.lang === "en" ? "en" : "bn";
        const { income, expense } = sums.get(s.user_id)!;
        const left = income - expense;
        const payload = JSON.stringify({
          title: lang === "en" ? `How ${monthLabel(month, lang)} went` : `${monthLabel(month, lang)} কেমন গেল`,
          body:
            lang === "en"
              ? `In ${taka(income, lang)}, out ${taka(expense, lang)}, ${left >= 0 ? "left" : "short"} ${taka(Math.abs(left), lang)}`
              : `আয় ${taka(income, lang)}, খরচ ${taka(expense, lang)}, ${left >= 0 ? "বেঁচেছে" : "ঘাটতি"} ${taka(Math.abs(left), lang)}`,
          url: `/dashboard?m=${month}`,
          tag: "month-summary",
        });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, timeout: 10_000 });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      },
    );
  }
  await inBatches(
    subs.filter((s) => !done.has(s.user_id)),
    SEND_AT_ONCE,
    async (s) => {
      const en = s.lang === "en";
      const payload = JSON.stringify({
        title: en ? "Anything spent today?" : "আজ কোনো খরচ হয়েছে?",
        body: en ? "Nothing written down yet today. Add it before you forget." : "আজ এখনো কিছু লেখা হয়নি। ভুলে যাওয়ার আগে লিখে রাখুন।",
        url: "/",
        tag: "daily-reminder",
        // Buttons under the reminder on Android, straight to writing it down.
        actions: [
          { action: "expense", title: en ? "Add expense" : "খরচ লিখুন", url: "/?add=expense" },
          { action: "voice", title: en ? "Say it" : "বলে লিখুন", url: "/voice" },
        ],
      });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 6, timeout: 10_000 });
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.id);
      }
    },
  );
  if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
  return NextResponse.json({ sent, skipped: subs.length - sent - gone.length, removed: gone.length });
}

/** Runs `work` over the items, at most `size` at a time. */
async function inBatches<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(work));
}

/** The users among these whose account the allowlist lets in (all of them when there is no list). */
async function allowedUsers(admin: SupabaseClient, ids: string[]): Promise<Set<string>> {
  if (isAllowedAccount("")) return new Set(ids);
  const out = new Set<string>();
  await inBatches(ids, 10, async (id) => {
    const { data } = await admin.auth.admin.getUserById(id);
    if (data.user && isAllowedAccount(data.user.email)) out.add(id);
  });
  return out;
}
