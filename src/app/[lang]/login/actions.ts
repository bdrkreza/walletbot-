"use server";

import { actionT } from "@/lib/i18n-action";
import { normalizePhone } from "@/lib/phone";
import { appUrl, recoveryForPhone, sendSlot } from "@/lib/recovery";
import { mailReady, sendMail } from "@/lib/smtp";
import { createAdminClient } from "@/lib/supabase/admin";

export interface PhoneResetResult {
  ok: boolean;
  message: string;
}

/**
 * "Forgot password?" for a phone account: mails a reset link to its proven recovery email. The
 * answer is the same whether or not the number has an account or a recovery email, so the form
 * tells no one which numbers are registered or where their mail goes.
 */
export async function requestPhoneReset(rawPhone: string): Promise<PhoneResetResult> {
  const t = await actionT();
  const phone = normalizePhone(String(rawPhone ?? "")) ?? normalizePhone(`0${String(rawPhone ?? "").trim()}`);
  if (!phone) return { ok: false, message: t("সঠিক মোবাইল নম্বর দিন।", "Enter a valid mobile number.") };
  const admin = createAdminClient();
  if (!admin || !mailReady()) return { ok: false, message: t("ইমেইল পাঠানো এখনো চালু করা হয়নি।", "Sending email isn't set up yet.") };

  const sent: PhoneResetResult = {
    ok: true,
    message: t(
      "এই নম্বরের অ্যাকাউন্টে রিকভারি ইমেইল যোগ করা থাকলে সেখানে পাসওয়ার্ড বদলানোর লিংক পাঠানো হয়েছে। না পেলে Spam দেখুন। রিকভারি ইমেইল যোগ করা না থাকলে কোনো মেইল যাবে না।",
      "If this number's account has a recovery email, a link to set a new password has been sent there. Check Spam if you don't see it. Without a recovery email, no mail is sent.",
    ),
  };

  const row = await recoveryForPhone(admin, phone);
  if (!row?.email || !row.verified_at) return sent;
  const slot = sendSlot(row.reset_sent_at, row.resets_day, row.resets_today, "reset");
  // Too many: the same answer, nothing sent (saying "wait" would tell that the account exists).
  if (!slot.ok) return sent;

  // Claimed with the send time read above, so two requests at once send one mail.
  let claim = admin
    .from("account_recovery")
    .update({ reset_sent_at: slot.at, resets_day: slot.day, resets_today: slot.count })
    .eq("user_id", row.user_id);
  claim = row.reset_sent_at ? claim.eq("reset_sent_at", row.reset_sent_at) : claim.is("reset_sent_at", null);
  const { data: claimed } = await claim.select("user_id");
  if (!claimed?.length) return sent;

  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: row.login_email });
  const token = data?.properties?.hashed_token;
  if (error || !token) {
    // Logged only: a different answer would tell that the account exists.
    console.error("recovery link failed", error?.message);
    return sent;
  }
  const link = `${appUrl()}/auth/confirm?token_hash=${encodeURIComponent(token)}&type=recovery`;
  try {
    await sendMail({
      to: row.email,
      subject: t("My Wallet: পাসওয়ার্ড বদলান", "My Wallet: set a new password"),
      text: t(
        `আপনার My Wallet অ্যাকাউন্টের (+${phone}) পাসওয়ার্ড বদলাতে এই লিংকটি খুলুন:\n\n${link}\n\nলিংকটি একবারই কাজ করবে, অল্প সময়ের জন্য। আপনি এটি না চাইলে এই মেইলটি উপেক্ষা করুন, আপনার পাসওয়ার্ড বদলাবে না।`,
        `To set a new password for your My Wallet account (+${phone}), open this link:\n\n${link}\n\nIt works once, for a short time. If you didn't ask for it, ignore this email; your password stays the same.`,
      ),
    });
  } catch (e) {
    console.error("recovery reset mail failed", (e as Error).message);
  }
  return sent;
}
