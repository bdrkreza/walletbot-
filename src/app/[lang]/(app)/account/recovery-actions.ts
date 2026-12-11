"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { actionT } from "@/lib/i18n-action";
import { phoneFromEmail } from "@/lib/phone";
import { CODE_GAP, CODE_MINUTES, CODE_TRIES, hashCode, isRealEmail, newCode, sameHash, sendSlot, type RecoveryRow } from "@/lib/recovery";
import { mailReady, sendMail } from "@/lib/smtp";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface RecoveryResult {
  ok: boolean;
  message: string;
  /** Seconds until another code may be sent (after a send, or when asked too soon). */
  resendIn?: number;
  /** A wrong code: tries left on this one. */
  triesLeft?: number;
  /** The code can't be used any more (expired, or too many wrong tries): only a new one helps. */
  dead?: boolean;
  /** The recovery email now in use, after a code is right. */
  email?: string;
}

/** A short notice mail, sent after the answer so it never holds it up; a failure is only logged. */
function noticeLater(to: string, subject: string, text: string) {
  after(async () => {
    try {
      await sendMail({ to, subject, text });
    } catch (e) {
      console.error("recovery notice mail failed", (e as Error).message);
    }
  });
}

/** The signed-in phone account and a service-role client, or why not. */
async function setUp() {
  const t = await actionT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { ok: false, t, error: t("আবার লগইন করুন।", "Please log in again.") } as const;
  if (!phoneFromEmail(user.email)) {
    return { ok: false, t, error: t("রিকভারি ইমেইল শুধু মোবাইল নম্বরের অ্যাকাউন্টের জন্য।", "A recovery email is only for mobile-number accounts.") } as const;
  }
  const admin = createAdminClient();
  if (!admin || !mailReady()) return { ok: false, t, error: t("ইমেইল পাঠানো এখনো চালু করা হয়নি।", "Sending email isn't set up yet.") } as const;
  return { ok: true, t, user: { id: user.id, email: user.email }, admin } as const;
}

async function readRow(admin: NonNullable<ReturnType<typeof createAdminClient>>, userId: string) {
  const { data } = await admin.from("account_recovery").select("*").eq("user_id", userId).maybeSingle();
  return (data as RecoveryRow | null) ?? null;
}

/** Mails a 6-digit code to the email, to prove it is the user's. */
export async function sendRecoveryCode(rawEmail: string): Promise<RecoveryResult> {
  const s = await setUp();
  if (!s.ok) return { ok: false, message: s.error };
  const { t, user, admin } = s;
  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (!isRealEmail(email)) return { ok: false, message: t("সঠিক ইমেইল দিন।", "Enter a valid email.") };

  const row = await readRow(admin, user.id);
  const slot = sendSlot(row?.code_sent_at ?? null, row?.codes_day ?? null, row?.codes_today ?? 0, "code");
  if (!slot.ok) {
    const waited = row?.code_sent_at ? (Date.now() - new Date(row.code_sent_at).getTime()) / 1000 : CODE_GAP;
    return {
      ok: false,
      resendIn: slot.why === "wait" ? Math.max(1, Math.ceil(CODE_GAP - waited)) : undefined,
      message:
        slot.why === "wait"
          ? t("একটু আগেই কোড পাঠানো হয়েছে। এক মিনিট পর আবার চেষ্টা করুন।", "A code was just sent. Try again in a minute.")
          : t("আজ অনেকবার কোড পাঠানো হয়েছে। কাল আবার চেষ্টা করুন।", "Too many codes today. Try again tomorrow."),
    };
  }

  const code = newCode();
  const { error } = await admin.from("account_recovery").upsert(
    {
      user_id: user.id,
      login_email: user.email.toLowerCase(),
      pending_email: email,
      code_hash: hashCode(user.id, code),
      code_expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
      code_tries: 0,
      code_sent_at: slot.at,
      codes_day: slot.day,
      codes_today: slot.count,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) {
    // Shown in the Vercel logs, to see why without guessing.
    console.error("recovery code save failed", error.code, error.message);
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }

  try {
    await sendMail({
      to: email,
      subject: t(`My Wallet যাচাই কোড: ${code}`, `My Wallet verification code: ${code}`),
      text: t(
        `আপনার My Wallet অ্যাকাউন্টে এই ইমেইলটি রিকভারি ইমেইল হিসেবে যোগ করার কোড:\n\n${code}\n\nকোডটি ${CODE_MINUTES} মিনিট কাজ করবে। আপনি এটি না চাইলে এই মেইলটি উপেক্ষা করুন।`,
        `Your code to add this email as the recovery email of your My Wallet account:\n\n${code}\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, ignore this email.`,
      ),
    });
  } catch (e) {
    console.error("recovery code mail failed", (e as Error).message);
    return { ok: false, message: t("ইমেইল পাঠানো যায়নি। ঠিকানাটি দেখে আবার চেষ্টা করুন।", "Couldn't send the email. Check the address and try again.") };
  }
  return { ok: true, resendIn: CODE_GAP, message: t("কোড পাঠানো হয়েছে। ইমেইল দেখুন (Spam-ও)।", "Code sent. Check your email (and Spam).") };
}

/** Checks the code; when right, the pending email becomes the recovery email. */
export async function verifyRecoveryCode(rawCode: string): Promise<RecoveryResult> {
  const s = await setUp();
  if (!s.ok) return { ok: false, message: s.error };
  const { t, user, admin } = s;
  const code = String(rawCode ?? "").replace(/\D/g, "");
  const row = await readRow(admin, user.id);
  if (!row?.pending_email || !row.code_hash || !row.code_expires_at) {
    return { ok: false, message: t("আগে কোড পাঠান।", "Send a code first.") };
  }
  if (new Date(row.code_expires_at).getTime() < Date.now() || row.code_tries >= CODE_TRIES) {
    return {
      ok: false,
      dead: true,
      message:
        row.code_tries >= CODE_TRIES
          ? t(`${CODE_TRIES} বার ভুল হয়েছে। নতুন কোড পাঠান।`, `${CODE_TRIES} wrong tries. Send a new code.`)
          : t("কোডের মেয়াদ শেষ। নতুন কোড পাঠান।", "The code has expired. Send a new one."),
    };
  }
  if (code.length !== 6 || !sameHash(hashCode(user.id, code), row.code_hash)) {
    // Counted only if the tries are still where they were read (two wrong tries at once count twice).
    await admin
      .from("account_recovery")
      .update({ code_tries: row.code_tries + 1, updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("code_tries", row.code_tries);
    const triesLeft = Math.max(0, CODE_TRIES - row.code_tries - 1);
    if (!triesLeft) {
      return { ok: false, dead: true, triesLeft, message: t(`${CODE_TRIES} বার ভুল হয়েছে। নতুন কোড পাঠান।`, `${CODE_TRIES} wrong tries. Send a new code.`) };
    }
    return { ok: false, triesLeft, message: t("কোড মেলেনি।", "That code isn't right.") };
  }
  const { data, error } = await admin
    .from("account_recovery")
    .update({
      email: row.pending_email,
      verified_at: new Date().toISOString(),
      pending_email: null,
      code_hash: null,
      code_expires_at: null,
      code_tries: 0,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .eq("code_hash", row.code_hash)
    .select("user_id");
  if (error || !data?.length) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  const phone = phoneFromEmail(user.email);
  noticeLater(
    row.pending_email,
    t("My Wallet: রিকভারি ইমেইল চালু হয়েছে", "My Wallet: recovery email is on"),
    t(
      `এই ইমেইলটি এখন আপনার My Wallet অ্যাকাউন্টের (+${phone}) রিকভারি ইমেইল। পাসওয়ার্ড ভুলে গেলে লগইন পেজে "পাসওয়ার্ড ভুলে গেছেন?" চাপুন, নতুন পাসওয়ার্ড দেওয়ার লিংক এখানে আসবে।`,
      `This email is now the recovery email of your My Wallet account (+${phone}). If you forget your password, tap "Forgot password?" on the login page and a link to set a new one will come here.`,
    ),
  );
  // The old address hears that it no longer gets reset links, in case the change wasn't its owner's.
  if (row.email && row.email !== row.pending_email) {
    noticeLater(
      row.email,
      t("My Wallet: রিকভারি ইমেইল বদলানো হয়েছে", "My Wallet: recovery email changed"),
      t(
        `আপনার My Wallet অ্যাকাউন্টের (+${phone}) রিকভারি ইমেইল বদলে অন্য ঠিকানা দেওয়া হয়েছে। পাসওয়ার্ড বদলানোর লিংক আর এখানে আসবে না। আপনি এটি না করে থাকলে অ্যাপে লগইন করে পাসওয়ার্ড বদলান।`,
        `The recovery email of your My Wallet account (+${phone}) was changed to another address. Password links won't come here any more. If you didn't do this, log in to the app and change your password.`,
      ),
    );
  }
  // The whole app: a path without the (app) route group in it would not match the page.
  revalidatePath("/[lang]", "layout");
  return { ok: true, email: row.pending_email, message: t("রিকভারি ইমেইল যোগ হয়েছে", "Recovery email added") };
}

/** Takes the recovery email away. */
export async function removeRecoveryEmail(): Promise<RecoveryResult> {
  const s = await setUp();
  if (!s.ok) return { ok: false, message: s.error };
  const { t, user, admin } = s;
  const row = await readRow(admin, user.id);
  const { error } = await admin
    .from("account_recovery")
    .update({ email: null, verified_at: null, pending_email: null, code_hash: null, code_expires_at: null, updated_at: new Date().toISOString() })
    .eq("user_id", user.id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't remove it. Please try again.") };
  if (row?.email) {
    const phone = phoneFromEmail(user.email);
    noticeLater(
      row.email,
      t("My Wallet: রিকভারি ইমেইল মুছে ফেলা হয়েছে", "My Wallet: recovery email removed"),
      t(
        `আপনার My Wallet অ্যাকাউন্ট (+${phone}) থেকে এই রিকভারি ইমেইল মুছে ফেলা হয়েছে। আপনি এটি না করে থাকলে অ্যাপে লগইন করে পাসওয়ার্ড বদলান।`,
        `This recovery email was removed from your My Wallet account (+${phone}). If you didn't do this, log in to the app and change your password.`,
      ),
    );
  }
  // The whole app: a path without the (app) route group in it would not match the page.
  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t("রিকভারি ইমেইল মুছে ফেলা হয়েছে", "Recovery email removed") };
}
