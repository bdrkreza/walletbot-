import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayDhaka } from "./format";
import { LEGACY_PHONE_EMAIL_DOMAIN, phoneFromEmail, phoneToEmail } from "./phone";

/** Minutes a code works for, and wrong tries allowed. */
export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;
/** Sends allowed: at most one per GAP seconds, PER_DAY in a Dhaka day. */
export const CODE_GAP = 60;
const RESET_GAP = 120;
const PER_DAY = 5;

export const isEmail = (v: string) => v.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(v);

/** A real inbox: not a phone account's internal sign-in address. */
export const isRealEmail = (v: string) => isEmail(v) && !phoneFromEmail(v);

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const hashCode = (userId: string, code: string) => createHash("sha256").update(`${userId}:${code}`).digest("hex");

export function sameHash(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export { maskEmail } from "./mask-email";

export interface RecoveryRow {
  user_id: string;
  login_email: string;
  email: string | null;
  verified_at: string | null;
  pending_email: string | null;
  code_hash: string | null;
  code_expires_at: string | null;
  code_tries: number;
  code_sent_at: string | null;
  codes_day: string | null;
  codes_today: number;
  reset_sent_at: string | null;
  resets_day: string | null;
  resets_today: number;
}

/**
 * Whether another send is allowed now, and the counter values to store with it. "wait": too soon
 * after the last one; "day": the day's sends are used up.
 */
export function sendSlot(lastAt: string | null, day: string | null, count: number, kind: "code" | "reset") {
  const gap = kind === "code" ? CODE_GAP : RESET_GAP;
  if (lastAt && Date.now() - new Date(lastAt).getTime() < gap * 1000) return { ok: false as const, why: "wait" as const };
  const today = todayDhaka();
  const used = day === today ? count : 0;
  if (used >= PER_DAY) return { ok: false as const, why: "day" as const };
  return { ok: true as const, day: today, count: used + 1, at: new Date().toISOString() };
}

/** The recovery row of the account signed in with this phone number (either address it may have). */
export async function recoveryForPhone(admin: SupabaseClient, phone: string): Promise<RecoveryRow | null> {
  const { data } = await admin
    .from("account_recovery")
    .select("*")
    .in("login_email", [phoneToEmail(phone), phoneToEmail(phone, LEGACY_PHONE_EMAIL_DOMAIN)])
    .limit(1)
    .maybeSingle();
  return (data as RecoveryRow | null) ?? null;
}

/** The app's own address, for links in mail. Never taken from the request: its Host can be forged. */
export const appUrl = () => (process.env.APP_URL || "https://bdwallet.vercel.app").replace(/\/$/, "");

/**
 * What the Account page shows of a recovery row: the proven email, and an email whose code can
 * still be entered (not expired, tries left), with the seconds until another code may be sent.
 */
export function recoveryView(
  row: Pick<RecoveryRow, "email" | "verified_at" | "pending_email" | "code_hash" | "code_expires_at" | "code_tries" | "code_sent_at"> | null,
) {
  const now = Date.now();
  const live = !!(row?.pending_email && row.code_hash && row.code_expires_at && new Date(row.code_expires_at).getTime() > now && row.code_tries < CODE_TRIES);
  return {
    email: row?.verified_at ? row.email : null,
    pending: live ? row!.pending_email : null,
    resendIn: live && row?.code_sent_at ? Math.max(0, Math.ceil(CODE_GAP - (now - new Date(row.code_sent_at).getTime()) / 1000)) : 0,
    triesLeft: live ? CODE_TRIES - row!.code_tries : CODE_TRIES,
  };
}
