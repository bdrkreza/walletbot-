"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { actionT } from "@/lib/i18n-action";
import { normalizePhone } from "@/lib/phone";
import { appUrl, maskEmail, recoveryForPhone, sendSlot } from "@/lib/recovery";
import { mailReady, sendMail } from "@/lib/smtp";
import { createAdminClient } from "@/lib/supabase/admin";

export interface PhoneResetResult {
  ok: boolean;
  message: string;
  /** The masked recovery email the link went to (or went to a moment ago). */
  sentTo?: string;
  /** The number has no recovery email (or no account): nothing could be sent. */
  noEmail?: boolean;
}

/** Numbers one connection may look up in an hour. */
const LOOKUPS_PER_HOUR = 10;

/** A hash of the caller's IP address (Vercel puts it first in x-forwarded-for). */
async function callerKey() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return createHash("sha256").update(`reset-lookup:${ip}`).digest("hex");
}

/**
 * "Forgot password?" for a phone account: mails a reset link to its proven recovery email and
 * says where it went, masked ("ra•••@gmail.com"), or that the number has none. That tells that a
 * number has an account, so each connection may look up only LOOKUPS_PER_HOUR numbers an hour.
 */
export async function requestPhoneReset(rawPhone: string): Promise<PhoneResetResult> {
  const t = await actionT();
  const phone = normalizePhone(String(rawPhone ?? "")) ?? normalizePhone(`0${String(rawPhone ?? "").trim()}`);
  if (!phone) return { ok: false, message: t("সঠিক মোবাইল নম্বর দিন।", "Enter a valid mobile number.") };
  const admin = createAdminClient();
  if (!admin || !mailReady()) return { ok: false, message: t("ইমেইল পাঠানো এখনো চালু করা হয়নি।", "Sending email isn't set up yet.") };

  const { data: allowed, error: limitError } = await admin.rpc("claim_reset_lookup", { p_ip_hash: await callerKey(), p_limit: LOOKUPS_PER_HOUR });
  if (limitError) {
    console.error("reset lookup limit failed", limitError.code, limitError.message);
    return { ok: false, message: t("এখন পাঠানো যাচ্ছে না। একটু পর আবার চেষ্টা করুন।", "Can't send right now. Please try again shortly.") };
  }
  if (!allowed) {
    return { ok: false, message: t("অনেকবার চেষ্টা হয়েছে। এক ঘণ্টা পর আবার চেষ্টা করুন।", "Too many tries. Please try again in an hour.") };
  }

  const row = await recoveryForPhone(admin, phone);
  if (!row?.email || !row.verified_at) {
    return {
      ok: true,
      noEmail: true,
      message: t(
        "এই নম্বরে রিকভারি ইমেইল যোগ করা নেই, তাই লিংক পাঠানো যায়নি। রিকভারি ইমেইল যোগ করতে হয় লগইন করা অবস্থায়, অ্যাকাউন্ট পেজ থেকে।",
        "This number has no recovery email, so no link could be sent. A recovery email is added while logged in, on the Account page.",
      ),
    };
  }
  const sentTo = maskEmail(row.email);

  const slot = sendSlot(row.reset_sent_at, row.resets_day, row.resets_today, "reset");
  if (!slot.ok) {
    return {
      ok: false,
      sentTo,
      message:
        slot.why === "wait"
          ? t(`একটু আগেই ${sentTo}-এ লিংক পাঠানো হয়েছে। ইমেইল দেখুন, বা ২ মিনিট পর আবার চেষ্টা করুন।`, `A link was just sent to ${sentTo}. Check your email, or try again in 2 minutes.`)
          : t("আজ অনেকবার লিংক পাঠানো হয়েছে। কাল আবার চেষ্টা করুন।", "Too many links today. Try again tomorrow."),
    };
  }

  // Claimed with the send time read above, so two requests at once send one mail.
  let claim = admin
    .from("account_recovery")
    .update({ reset_sent_at: slot.at, resets_day: slot.day, resets_today: slot.count })
    .eq("user_id", row.user_id);
  claim = row.reset_sent_at ? claim.eq("reset_sent_at", row.reset_sent_at) : claim.is("reset_sent_at", null);
  const { data: claimed } = await claim.select("user_id");
  // Another request just claimed it: that one is sending.
  if (!claimed?.length) return { ok: true, sentTo, message: "" };

  const failed: PhoneResetResult = { ok: false, message: t("ইমেইল পাঠানো যায়নি। একটু পর আবার চেষ্টা করুন।", "Couldn't send the email. Please try again shortly.") };
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: row.login_email });
  const token = data?.properties?.hashed_token;
  if (error || !token) {
    console.error("recovery link failed", error?.message);
    return failed;
  }
  const link = `${appUrl()}/auth/confirm?token_hash=${encodeURIComponent(token)}&type=recovery`;
  try {
    await sendMail({
      to: row.email,
      subject: t("My Wallet: নতুন PIN বা পাসওয়ার্ড", "My Wallet: set a new PIN or password"),
      text: t(
        `আপনার My Wallet অ্যাকাউন্টের (+${phone}) নতুন PIN বা পাসওয়ার্ড ঠিক করতে এই লিংকটি খুলুন:\n\n${link}\n\nলিংকটি একবারই কাজ করবে, অল্প সময়ের জন্য। আপনি এটি না চাইলে এই মেইলটি উপেক্ষা করুন, কিছুই বদলাবে না।`,
        `To set a new PIN or password for your My Wallet account (+${phone}), open this link:\n\n${link}\n\nIt works once, for a short time. If you didn't ask for it, ignore this email; nothing changes.`,
      ),
    });
  } catch (e) {
    console.error("recovery reset mail failed", (e as Error).message);
    return failed;
  }
  return { ok: true, sentTo, message: "" };
}
