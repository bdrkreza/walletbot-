import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import webpush from "web-push";
import { monthEnd, monthLabel, taka, todayDhaka } from "@/lib/format";
import { isAllowedAccount } from "@/lib/allowlist";
import { billEvent, depositEvent, insightEvent, monthEvent, noticeView, reminderEvent, restockEvent, warrantyEvent, wishEvent } from "@/lib/notifications";
import { addDays as plusDays, findRestock, neededTomorrow, RESTOCK_DAYS, type RestockRow } from "@/lib/restock";
import { endsTonight } from "@/lib/wishlist";
import { noticeTonight } from "@/lib/warranty";
import { weekOf, type SpendRow } from "@/lib/insights";
import { makeInsight } from "@/lib/insight-make";
import { nameIn } from "@/lib/categories";
import { isPushEndpoint } from "@/lib/push-hosts";
import { TOMBSTONE_DAYS } from "@/lib/sync-config";
import { AI_TIMING_DAYS } from "@/lib/ai-timing";
import { depositEvents, isDepositKind, type Deposit, type DepositEvent, type Payout } from "@/lib/deposits";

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
/** Accounts given the week's advice in one night: each may wait seconds on the AI. */
const INSIGHTS_AT_MOST = 30;

// The AI may answer slowly for the week's advice on Friday night.
export const maxDuration = 60;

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
  // Notes of deleted rows, for phones keeping a copy (lib/local-db): a phone that has not synced
  // in TOMBSTONE_DAYS starts over with a full copy, so older notes are not needed.
  await admin
    .from("deleted_rows")
    .delete()
    .lt("deleted_at", new Date(Date.now() - TOMBSTONE_DAYS * 86_400_000).toISOString())
    .then(({ error: e }) => e && console.error("clearing old deleted-row notes failed", e.message));

  // The AI chat's answer times (Account → AI-র গতি): a month is enough to see how it goes.
  await admin
    .from("ai_timings")
    .delete()
    .lt("at", new Date(Date.now() - AI_TIMING_DAYS * 86_400_000).toISOString())
    .then(({ error: e }) => e && console.error("clearing old AI timings failed", e.message));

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

  // The night before a repeating expense's day (rent, a bill): a push saying what comes
  // tomorrow and how much, so the money is ready. It is added by itself on the day, as before.
  {
    const next = new Date(`${todayDhaka()}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const tomorrow = next.toISOString().slice(0, 10);
    const day = Number(tomorrow.slice(8));
    // A day the month doesn't have (the 31st in a 30-day month) falls on its last day.
    const lastDay = tomorrow === monthEnd(tomorrow.slice(0, 7));
    let q = admin.from("recurring").select("user_id, amount, category, day").in("user_id", users).eq("active", true).eq("kind", "expense");
    q = lastDay ? q.gte("day", day) : q.eq("day", day);
    const { data: bills, error: billError } = await q.order("amount", { ascending: false });
    if (billError) console.error("reading repeating expenses failed", billError.message);
    const due = new Map<string, { first: string; count: number; total: number }>();
    for (const b of bills ?? []) {
      const d = due.get(b.user_id) ?? { first: b.category as string, count: 0, total: 0 };
      d.count++;
      d.total += Number(b.amount);
      due.set(b.user_id, d);
    }
    if (due.size) {
      const { error: e } = await admin.from("notifications").upsert(
        [...due].map(([user_id, d]) => ({ ...billEvent(tomorrow, d.first, d.count, d.total), user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
      if (e) console.error("saving bill notifications failed", e.message);
    }
    await inBatches(
      subs.filter((s) => due.has(s.user_id)),
      SEND_AT_ONCE,
      async (s) => {
        const lang = s.lang === "en" ? "en" : "bn";
        const d = due.get(s.user_id)!;
        const first = nameIn(d.first, lang);
        const payload = JSON.stringify({
          title: lang === "en" ? "Repeating expenses due tomorrow" : "কাল নিয়মিত খরচের দিন",
          body:
            lang === "en"
              ? `${first}${d.count > 1 ? ` and ${d.count - 1} more` : ""}, ${taka(d.total, lang)} in all`
              : `${first}${d.count > 1 ? ` ও আরো ${(d.count - 1).toLocaleString("bn-BD")}টি` : ""}, মোট ${taka(d.total, lang)}`,
          url: "/recurring",
          tag: "bills-tomorrow",
        });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, timeout: 10_000 });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      },
    );
  }

  // The night before a DPS installment, a sanchayapatra profit payment or a scheme's end: what and
  // how much, so the money is ready (or looked for). Once per account per day; a failure only skips it.
  {
    const next = new Date(`${todayDhaka()}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const tomorrow = next.toISOString().slice(0, 10);
    const { data: rows, error: depError } = await admin
      .from("deposits")
      .select("id, user_id, kind, name, amount, rate, start_on, months, every, tax, closed")
      .in("user_id", users)
      .eq("closed", false);
    if (depError) console.error("reading savings schemes failed", depError.message);
    const due = new Map<string, { name: string; what: DepositEvent["kind"]; count: number; total: number }>();
    for (const r of rows ?? []) {
      if (!isDepositKind(r.kind)) continue;
      const d: Deposit = {
        id: r.id,
        kind: r.kind,
        name: r.name,
        amount: Number(r.amount),
        rate: Number(r.rate),
        start: r.start_on,
        months: Number(r.months),
        every: Number(r.every) as Payout,
        tax: Number(r.tax),
        closed: false,
      };
      for (const e of depositEvents(d, tomorrow, tomorrow)) {
        const x = due.get(r.user_id) ?? { name: d.name, what: e.kind, count: 0, total: 0 };
        x.count++;
        x.total += e.amount;
        due.set(r.user_id, x);
      }
    }
    if (due.size) {
      const { error: e } = await admin.from("notifications").upsert(
        [...due].map(([user_id, x]) => ({ ...depositEvent(tomorrow, x.name, x.what, x.count, x.total), user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
      if (e) console.error("saving savings notifications failed", e.message);
    }
    await inBatches(
      subs.filter((s) => due.has(s.user_id)),
      SEND_AT_ONCE,
      async (s) => {
        const lang = s.lang === "en" ? "en" : "bn";
        const x = due.get(s.user_id)!;
        const event = depositEvent(tomorrow, x.name, x.what, x.count, x.total);
        const view = noticeView({ id: "", kind: "deposit", data: event.data, at: "", read: false }, lang);
        const payload = JSON.stringify({ title: view.title, body: view.body, url: "/deposits", tag: "deposits-tomorrow" });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, timeout: 10_000 });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      },
    );
  }

  // A warranty running out: a month before, and the night before, so anything wrong is fixed
  // while it is covered. Once per account per night; a failure only skips it.
  {
    const today = todayDhaka();
    const { data: rows, error: wError } = await admin.from("warranties").select("user_id, name, bought_on, months").in("user_id", users);
    if (wError) console.error("reading warranties failed", wError.message);
    const due = new Map<string, { name: string; stage: "month" | "tomorrow"; count: number }>();
    for (const r of rows ?? []) {
      const stage = noticeTonight({ bought: r.bought_on, months: Number(r.months) }, today);
      if (!stage) continue;
      const x = due.get(r.user_id);
      // The one ending tomorrow is named first.
      if (!x || (stage === "tomorrow" && x.stage === "month")) due.set(r.user_id, { name: r.name, stage, count: (x?.count ?? 0) + 1 });
      else x.count++;
    }
    if (due.size) {
      const { error: e } = await admin.from("notifications").upsert(
        [...due].map(([user_id, x]) => ({ ...warrantyEvent(today, x.name, x.stage, x.count), user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
      if (e) console.error("saving warranty notifications failed", e.message);
    }
    await inBatches(
      subs.filter((s) => due.has(s.user_id)),
      SEND_AT_ONCE,
      async (s) => {
        const lang = s.lang === "en" ? "en" : "bn";
        const x = due.get(s.user_id)!;
        const event = warrantyEvent(today, x.name, x.stage, x.count);
        const view = noticeView({ id: "", kind: "warranty", data: event.data, at: "", read: false }, lang);
        const payload = JSON.stringify({ title: view.title, body: view.body, url: "/warranty", tag: "warranty" });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, timeout: 10_000 });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      },
    );
  }

  // A wish whose wait ends today: is it still wanted? Once per account per night; a failure only
  // skips it.
  {
    const today = todayDhaka();
    const { data: rows, error: wError } = await admin.from("wishes").select("user_id, name, until, state").eq("until", today).eq("state", "waiting").in("user_id", users);
    if (wError && wError.code !== "42P01" && wError.code !== "PGRST205") console.error("reading wishes failed", wError.message);
    const due = new Map<string, { name: string; count: number }>();
    for (const r of rows ?? []) {
      if (!endsTonight({ until: r.until, state: r.state }, today)) continue;
      const x = due.get(r.user_id);
      if (x) x.count++;
      else due.set(r.user_id, { name: r.name, count: 1 });
    }
    if (due.size) {
      const { error: e } = await admin.from("notifications").upsert(
        [...due].map(([user_id, x]) => ({ ...wishEvent(today, x.name, x.count), user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
      if (e) console.error("saving wish notifications failed", e.message);
    }
    await inBatches(
      subs.filter((s) => due.has(s.user_id)),
      SEND_AT_ONCE,
      async (s) => {
        const lang = s.lang === "en" ? "en" : "bn";
        const x = due.get(s.user_id)!;
        const event = wishEvent(today, x.name, x.count);
        const view = noticeView({ id: "", kind: "wish", data: event.data, at: "", read: false }, lang);
        const payload = JSON.stringify({ title: view.title, body: view.body, url: "/wishlist", tag: "wish" });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, timeout: 10_000 });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      },
    );
  }

  // Something bought again and again that will be needed tomorrow, going by the gaps between the
  // times it was bought (lib/restock). Once per account per night; a failure only skips it.
  {
    const today = todayDhaka();
    const cols = "user_id, occurred_on, amount, note, categories(name)";
    const read = (withBook: boolean) =>
      admin
        .from("transactions")
        .select(withBook ? `${cols}, price_notes(item, qty, unit)` : cols)
        .in("user_id", users)
        .eq("kind", "expense")
        .gte("occurred_on", plusDays(today, -RESTOCK_DAYS))
        .lte("occurred_on", today)
        .limit(100_000);
    let got = await read(true);
    if (got.error) got = await read(false);
    if (got.error) console.error("reading entries for restock failed", got.error.message);
    const { data: recurring } = await admin.from("recurring").select("user_id, kind, category, amount, active").in("user_id", users);
    const byUser = new Map<string, RestockRow[]>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const r of (got.data ?? []) as any[]) {
      const book = Array.isArray(r.price_notes) ? r.price_notes[0] : r.price_notes;
      const cat = Array.isArray(r.categories) ? r.categories[0] : r.categories;
      const row: RestockRow = { date: r.occurred_on, amount: Number(r.amount), category: cat?.name ?? "", note: r.note ?? null, item: book?.item ?? null, qty: book ? Number(book.qty) : null, unit: book?.unit ?? null };
      const list = byUser.get(r.user_id);
      if (list) list.push(row);
      else byUser.set(r.user_id, [row]);
    }
    const due = new Map<string, { name: string; count: number }>();
    for (const [user_id, rows] of byUser) {
      const live = (recurring ?? []).filter((x) => x.user_id === user_id && x.active !== false).map((x) => ({ kind: String(x.kind), category: String(x.category), amount: Number(x.amount) }));
      const soon = neededTomorrow(findRestock(rows, today, live));
      if (soon.length) due.set(user_id, { name: soon[0].name, count: soon.length });
    }
    if (due.size) {
      const { error: e } = await admin.from("notifications").upsert(
        [...due].map(([user_id, x]) => ({ ...restockEvent(today, x.name, x.count), user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
      if (e) console.error("saving restock notifications failed", e.message);
    }
    await inBatches(
      subs.filter((s) => due.has(s.user_id)),
      SEND_AT_ONCE,
      async (s) => {
        const lang = s.lang === "en" ? "en" : "bn";
        const x = due.get(s.user_id)!;
        const event = restockEvent(today, x.name, x.count);
        const view = noticeView({ id: "", kind: "restock", data: event.data, at: "", read: false }, lang);
        const payload = JSON.stringify({ title: view.title, body: view.body, url: "/shopping", tag: "restock" });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, timeout: 10_000 });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      },
    );
  }

  // On Friday night, the end of the Saturday-to-Friday week, each account with push gets a few
  // lines on how the week went, kept for the week that starts tomorrow, so Home shows them from
  // Saturday morning, and the first one comes as a push. A failure only skips it.
  if (new Date(`${todayDhaka()}T12:00:00Z`).getUTCDay() === 5) {
    const day = todayDhaka();
    const next = new Date(`${day}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const week = weekOf(next.toISOString().slice(0, 10));
    const from = new Date(`${day}T12:00:00Z`);
    from.setUTCDate(from.getUTCDate() - 59);
    const { data: have } = await admin.from("insights").select("user_id").in("user_id", users).eq("week", week);
    const made = new Set((have ?? []).map((r) => r.user_id as string));
    const langOf = new Map(subs.map((s) => [s.user_id as string, s.lang === "en" ? ("en" as const) : ("bn" as const)]));
    const lines = new Map<string, string>();
    await inBatches(
      users.filter((u) => !made.has(u)).slice(0, INSIGHTS_AT_MOST),
      5,
      async (user_id) => {
        // The service role sees every account's rows, so each read names the account.
        const [{ data: txs, error: txError }, { data: settings }] = await Promise.all([
          admin.from("transactions").select("amount, occurred_on, categories(name)").eq("user_id", user_id).eq("kind", "expense").gte("occurred_on", from.toISOString().slice(0, 10)).lte("occurred_on", day).limit(5000),
          admin.from("user_settings").select("monthly_budget").eq("user_id", user_id).maybeSingle(),
        ]);
        if (txError) return;
        const rows: SpendRow[] = (txs ?? []).map((r) => {
          const cat = r.categories as unknown as { name?: string } | { name?: string }[] | null;
          const name = Array.isArray(cat) ? cat[0]?.name : cat?.name;
          return { amount: Number(r.amount), date: r.occurred_on as string, category: name ?? "অন্যান্য" };
        });
        const budget = settings?.monthly_budget == null ? null : Number(settings.monthly_budget);
        const lang = langOf.get(user_id) ?? "bn";
        const insight = await makeInsight(rows, day, budget && budget > 0 ? budget : null, lang, true);
        if (!insight) return;
        const { error: e } = await admin
          .from("insights")
          .upsert({ user_id, week, lang, lines: insight.lines, facts: insight.facts, by_ai: insight.byAi }, { onConflict: "user_id,week" });
        if (e) return console.error("keeping the week's advice failed", e.message);
        lines.set(user_id, insight.lines[0]);
      },
    );
    if (lines.size) {
      const { error: e } = await admin.from("notifications").upsert(
        [...lines].map(([user_id, line]) => ({ ...insightEvent(week, line), user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
      if (e) console.error("saving advice notifications failed", e.message);
    }
    await inBatches(
      subs.filter((s) => lines.has(s.user_id)),
      SEND_AT_ONCE,
      async (s) => {
        const en = s.lang === "en";
        const payload = JSON.stringify({ title: en ? "This week's advice" : "এ সপ্তাহের পরামর্শ", body: lines.get(s.user_id), url: "/", tag: "week-advice" });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, timeout: 10_000 });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      },
    );
  }

  // On a month's last night, everyone who wrote anything in it gets the month in one line: what
  // came in, what went out, what is left. It goes to the bell too. A failure here only skips it.
  const today = todayDhaka();
  const month = today.slice(0, 7);
  if (today === monthEnd(month)) {
    const { data: txs, error: txError } = await admin.from("transactions").select("user_id, kind, amount").in("user_id", users).gte("occurred_on", `${month}-01`).lte("occurred_on", today).limit(50_000);
    if (txError) console.error("reading the month's entries failed", txError.message);
    // What each account spent. Income is left out of the notice: it shows on the lock screen.
    const sums = new Map<string, number>();
    for (const r of txs ?? []) sums.set(r.user_id, (sums.get(r.user_id) ?? 0) + (r.kind === "expense" ? Number(r.amount) : 0));
    if (sums.size) {
      const { error: e } = await admin.from("notifications").upsert(
        [...sums].map(([user_id, spent]) => ({ ...monthEvent(month, spent), user_id })),
        { onConflict: "user_id,key", ignoreDuplicates: true },
      );
      if (e) console.error("saving month notifications failed", e.message);
    }
    await inBatches(
      subs.filter((s) => sums.has(s.user_id)),
      SEND_AT_ONCE,
      async (s) => {
        const lang = s.lang === "en" ? "en" : "bn";
        const spent = sums.get(s.user_id)!;
        const payload = JSON.stringify({
          title: lang === "en" ? `How ${monthLabel(month, lang)} went` : `${monthLabel(month, lang)} কেমন গেল`,
          body: lang === "en" ? `Spent ${taka(spent, lang)} this month` : `এ মাসে খরচ ${taka(spent, lang)}`,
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
