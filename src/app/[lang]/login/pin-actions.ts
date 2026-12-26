"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { isAllowedAccount } from "@/lib/allowlist";
import { actionT } from "@/lib/i18n-action";
import { LEGACY_PHONE_EMAIL_DOMAIN, normalizePhone, phoneFromEmail, phoneToEmail } from "@/lib/phone";
import { cleanPin, easyPin, minutesLeft } from "@/lib/pin";
import { pinPassword, pinSecret } from "@/lib/pin-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Wrong PINs in a row before the number is locked for a while (claim_pin_try). */
const TRIES = 5;
/** Numbers one connection may ask about in an hour: whether one has an account is told. */
const KIND_LOOKUPS_PER_HOUR = 30;
/** Accounts one connection may open in an hour. */
const SIGNUPS_PER_HOUR = 5;

export type PhoneKind = "pin" | "password" | "new";
export interface PinResult {
  ok: boolean;
  message: string;
  /** The session the PIN opened: the page sets it in the browser (auth.setSession). */
  tokens?: { access_token: string; refresh_token: string };
  /** The number is locked for now: the PIN boxes stay shut. */
  locked?: boolean;
}

async function callerKey(what: string) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return createHash("sha256").update(`${what}:${ip}`).digest("hex");
}

/** The number typed, as 8801XXXXXXXXX (with or without its leading 0), or null. */
function phoneOf(raw: unknown) {
  const v = String(raw ?? "").trim();
  return normalizePhone(v) ?? normalizePhone(`0${v}`);
}

/** A client with the public key and no stored session: only to sign in and hand the session on. */
function plainClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function underLimit(admin: NonNullable<ReturnType<typeof createAdminClient>>, what: string, limit: number) {
  const { data, error } = await admin.rpc("claim_reset_lookup", { p_ip_hash: await callerKey(what), p_limit: limit });
  if (error) console.error("limit failed", what, error.code, error.message);
  return !error && data === true;
}

async function accountFor(admin: NonNullable<ReturnType<typeof createAdminClient>>, phone: string) {
  const { data, error } = await admin.rpc("phone_account", {
    p_emails: [phoneToEmail(phone), phoneToEmail(phone, LEGACY_PHONE_EMAIL_DOMAIN)],
  });
  if (error) throw error;
  const row = (data as { kind: "pin" | "password"; email: string }[] | null)?.[0];
  return row ?? null;
}

/**
 * After the number is typed: a PIN account asks for its PIN, an older one for its password, and a
 * number with no account sets a PIN to open one. That tells whether a number has an account, so
 * each connection may ask about only so many numbers an hour.
 */
export async function phoneKind(raw: string): Promise<{ ok: boolean; message: string; kind?: PhoneKind; phone?: string }> {
  const t = await actionT();
  const phone = phoneOf(raw);
  if (!phone) return { ok: false, message: t("সঠিক মোবাইল নম্বর দিন (যেমন 1712345678)।", "Enter a valid mobile number (e.g. 1712345678).") };
  const admin = createAdminClient();
  if (!admin || !pinSecret()) return { ok: false, message: t("PIN দিয়ে লগইন এখনো চালু হয়নি।", "PIN login isn't set up yet.") };
  if (!(await underLimit(admin, "phone-kind", KIND_LOOKUPS_PER_HOUR))) {
    return { ok: false, message: t("অনেকবার চেষ্টা হয়েছে। এক ঘণ্টা পর আবার চেষ্টা করুন।", "Too many tries. Please try again in an hour.") };
  }
  try {
    const row = await accountFor(admin, phone);
    return { ok: true, message: "", phone, kind: row?.kind ?? "new" };
  } catch (e) {
    console.error("phone kind failed", (e as Error).message);
    return { ok: false, message: t("এখন হচ্ছে না। একটু পর আবার চেষ্টা করুন।", "Can't do that right now. Please try again shortly.") };
  }
}

/** Signs in with the number's PIN, each try counted first; the number locks after TRIES wrong ones. */
export async function pinLogin(raw: string, rawPin: string): Promise<PinResult> {
  const t = await actionT();
  const phone = phoneOf(raw);
  const pin = cleanPin(rawPin);
  if (!phone || !pin) return { ok: false, message: t("৬ সংখ্যার PIN দিন।", "Enter your 6-digit PIN.") };
  const admin = createAdminClient();
  const plain = plainClient();
  const secret = pinSecret();
  const busy = { ok: false, message: t("এখন হচ্ছে না। একটু পর আবার চেষ্টা করুন।", "Can't do that right now. Please try again shortly.") };
  if (!admin || !plain || !secret) return busy;

  const { data: claim, error: claimError } = await admin.rpc("claim_pin_try", { p_phone: phone });
  const tries = (claim as { locked_until: string | null; fails: number }[] | null)?.[0];
  if (claimError || !tries) {
    console.error("pin try failed", claimError?.code, claimError?.message);
    return busy;
  }
  const locked = (until: string) => ({
    ok: false,
    locked: true,
    message: t(
      `অনেকবার ভুল PIN দেওয়া হয়েছে। ${minutesLeft(until)} মিনিট পর আবার চেষ্টা করুন, অথবা "PIN ভুলে গেছেন?" চাপুন।`,
      `Too many wrong PINs. Try again in ${minutesLeft(until)} min, or tap "Forgot PIN?".`,
    ),
  });
  if (tries.locked_until) return locked(tries.locked_until);

  let account: Awaited<ReturnType<typeof accountFor>>;
  try {
    account = await accountFor(admin, phone);
  } catch {
    return busy;
  }
  const { data, error } = account?.kind === "pin"
    ? await plain.auth.signInWithPassword({ email: account.email, password: pinPassword(phone, pin, secret) })
    : { data: null, error: { code: "invalid_credentials" } };
  if (data?.session) {
    await admin.rpc("clear_pin_tries", { p_phone: phone });
    return { ok: true, message: "", tokens: { access_token: data.session.access_token, refresh_token: data.session.refresh_token } };
  }
  if (error?.code !== "invalid_credentials") {
    console.error("pin sign-in failed", error?.code);
    return busy;
  }
  if (tries.fails % TRIES === 0) return locked(new Date(Date.now() + 15 * 60000).toISOString());
  const left = TRIES - (tries.fails % TRIES);
  return {
    ok: false,
    message: t(`PIN ভুল। আর ${left} বার চেষ্টা করা যাবে।`, `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.`),
  };
}

/** Opens an account for a number that has none, with the PIN chosen, and signs it in. */
export async function pinSignup(raw: string, rawPin: string, rawName?: string): Promise<PinResult> {
  const t = await actionT();
  const phone = phoneOf(raw);
  const pin = cleanPin(rawPin);
  const name = String(rawName ?? "").trim().slice(0, 60);
  if (!phone) return { ok: false, message: t("সঠিক মোবাইল নম্বর দিন।", "Enter a valid mobile number.") };
  if (!pin) return { ok: false, message: t("৬ সংখ্যার PIN দিন।", "Enter a 6-digit PIN.") };
  if (easyPin(pin)) return { ok: false, message: t("এই PIN সহজে আন্দাজ করা যায়। অন্য একটা দিন।", "That PIN is easy to guess. Choose another.") };
  if (!isAllowedAccount(phoneToEmail(phone))) {
    return { ok: false, message: t("এই নম্বর দিয়ে অ্যাপটি ব্যবহারের অনুমতি নেই।", "This number isn't allowed to use the app.") };
  }
  const admin = createAdminClient();
  const plain = plainClient();
  const secret = pinSecret();
  const busy = { ok: false, message: t("এখন হচ্ছে না। একটু পর আবার চেষ্টা করুন।", "Can't do that right now. Please try again shortly.") };
  if (!admin || !plain || !secret) return busy;
  if (!(await underLimit(admin, "pin-signup", SIGNUPS_PER_HOUR))) {
    return { ok: false, message: t("অনেকবার চেষ্টা হয়েছে। এক ঘণ্টা পর আবার চেষ্টা করুন।", "Too many tries. Please try again in an hour.") };
  }
  const email = phoneToEmail(phone);
  const password = pinPassword(phone, pin, secret);
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { pin: true },
    // No name is asked at sign-up any more (Home asks for one later); an old page may still send one.
    user_metadata: name ? { full_name: name } : {},
  });
  if (error) {
    if (error.code === "email_exists" || error.status === 422) {
      return { ok: false, message: t("এই নম্বরে আগেই অ্যাকাউন্ট আছে। PIN দিয়ে লগইন করুন।", "This number already has an account. Log in with its PIN.") };
    }
    console.error("pin signup failed", error.code, error.message);
    return busy;
  }
  const { data } = await plain.auth.signInWithPassword({ email, password });
  if (!data?.session) return busy;
  return { ok: true, message: "", tokens: { access_token: data.session.access_token, refresh_token: data.session.refresh_token } };
}

/**
 * Sets a new PIN for the phone account signed in (reached from the recovery email, or from the
 * Account page). An account made with a password before PINs becomes a PIN account here.
 */
export async function setMyPin(rawPin: string): Promise<{ ok: boolean; message: string }> {
  const t = await actionT();
  const pin = cleanPin(rawPin);
  if (!pin) return { ok: false, message: t("৬ সংখ্যার PIN দিন।", "Enter a 6-digit PIN.") };
  if (easyPin(pin)) return { ok: false, message: t("এই PIN সহজে আন্দাজ করা যায়। অন্য একটা দিন।", "That PIN is easy to guess. Choose another.") };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  const phone = typeof claims?.email === "string" ? phoneFromEmail(claims.email) : null;
  if (!claims?.sub || !phone) return { ok: false, message: t("PIN শুধু মোবাইল নম্বরের অ্যাকাউন্টে।", "A PIN is only for mobile-number accounts.") };
  const admin = createAdminClient();
  const secret = pinSecret();
  if (!admin || !secret) return { ok: false, message: t("এখন হচ্ছে না। একটু পর আবার চেষ্টা করুন।", "Can't do that right now. Please try again shortly.") };
  const { error } = await admin.auth.admin.updateUserById(claims.sub, {
    password: pinPassword(phone, pin, secret),
    app_metadata: { pin: true },
  });
  if (error) {
    console.error("set pin failed", error.code, error.message);
    return { ok: false, message: t("হয়নি। আবার চেষ্টা করুন।", "That didn't work. Please try again.") };
  }
  await admin.rpc("clear_pin_tries", { p_phone: phone });
  return { ok: true, message: "" };
}
