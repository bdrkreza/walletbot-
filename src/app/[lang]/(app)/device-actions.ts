"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import webpush from "web-push";
import { deviceLabel, isDeviceKey, NEW_LOGIN_MS } from "@/lib/devices";
import { actionT } from "@/lib/i18n-action";
import { loginEvent, noticeTime } from "@/lib/notifications";
import { isPushEndpoint } from "@/lib/push-hosts";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** When this session signed in (password, Google, passkey), from the token; null if it doesn't say. */
function signedInAt(amr: unknown): number | null {
  if (!Array.isArray(amr)) return null;
  const times = amr.map((a) => (a && typeof a === "object" && typeof a.timestamp === "number" ? a.timestamp * 1000 : 0));
  const latest = Math.max(0, ...times);
  return latest > 0 ? latest : null;
}

/**
 * Called once each time the app is opened: notes this phone (its own random key) as in use. A
 * phone the account had not been used on, just signed in to while the account was already in
 * use elsewhere, is a new login: the other phones get a push and the bell a notification, so a
 * login that wasn't the owner's is seen at once. Phones that were signed in before this was
 * added are noted quietly (their login is not new).
 * `ownEndpoint` is this phone's push subscription, if any, so it isn't told about itself.
 */
export async function seenDevice(key: unknown, ownEndpoint: unknown): Promise<{ ok: boolean }> {
  if (!isDeviceKey(key)) return { ok: false };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return { ok: false };
  const session = typeof claims.session_id === "string" ? claims.session_id : null;
  const label = deviceLabel((await headers()).get("user-agent") ?? "");

  // Fails before the migration has run: nothing to note then.
  const { data: rows, error } = await supabase.from("devices").select("id, device_key").limit(50);
  if (error) return { ok: false };
  const mine = rows.find((r) => r.device_key === key);
  if (mine) {
    await supabase.from("devices").update({ label, session_id: session, last_seen_at: new Date().toISOString() }).eq("id", mine.id);
    return { ok: true };
  }

  const { data: made, error: insertError } = await supabase.from("devices").insert({ device_key: key, label, session_id: session }).select("id").single();
  // Two tabs opened at once: the other one noted it.
  if (insertError || !made) return { ok: insertError?.code === "23505" };

  const at = signedInAt(claims.amr);
  if (rows.length > 0 && at !== null && Date.now() - at < NEW_LOGIN_MS) {
    await tellOtherPhones(supabase, made.id, label, typeof ownEndpoint === "string" ? ownEndpoint : null);
  }
  return { ok: true };
}

/** The bell's notification, and a push to every phone that gets them (but this one). */
async function tellOtherPhones(supabase: Supabase, device: string, label: string, ownEndpoint: string | null) {
  const { error } = await supabase.from("notifications").upsert(loginEvent(device, label), { onConflict: "user_id,key", ignoreDuplicates: true });
  if (error) console.error("saving the login notification failed", error.message);

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return;
  const { data: subs } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth, lang");
  const targets = (subs ?? []).filter((s) => isPushEndpoint(s.endpoint) && s.endpoint !== ownEndpoint);
  if (!targets.length) return;

  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://bdwallet.vercel.app", publicKey, privateKey);
  const now = new Date().toISOString();
  const gone: string[] = [];
  await Promise.all(
    targets.map(async (s) => {
      const en = s.lang === "en";
      const time = noticeTime(now, en ? "en" : "bn");
      const payload = JSON.stringify({
        title: en ? "Signed in on a new phone" : "নতুন ফোনে লগইন হয়েছে",
        body: en ? `${label}, ${time}. Not you? Tap to sign it out.` : `${label}, ${time}। আপনি না হলে চেপে বের করে দিন।`,
        url: "/account#devices",
        tag: `login-${device}`,
      });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, timeout: 10_000 });
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.id);
      }
    }),
  );
  if (gone.length) await supabase.from("push_subscriptions").delete().in("id", gone);
}

/**
 * Signs the account out on every other phone and browser: their login sessions are ended on the
 * server, so their refresh tokens stop working. The access token each one holds still lasts until
 * it runs out (at most an hour), then the app there asks for the password.
 */
export async function signOutOtherDevices(key: unknown): Promise<{ ok: boolean; message: string }> {
  const t = await actionT();
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) return { ok: false, message: t("বের করা গেল না। নেট দেখে আবার চেষ্টা করুন।", "Couldn't sign them out. Check the connection and try again.") };
  if (isDeviceKey(key)) await supabase.from("devices").delete().neq("device_key", key);
  revalidatePath("/[lang]", "layout");
  return {
    ok: true,
    message: t(
      "বাকি সব ফোন থেকে বের করা হয়েছে। সেগুলোতে কিছুক্ষণের মধ্যে আবার পাসওয়ার্ড চাইবে।",
      "Signed out everywhere else. Those phones will ask for the password again shortly.",
    ),
  };
}
