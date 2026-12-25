"use client";

import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/components/LangProvider";
import { createClient } from "@/lib/supabase/client";
import { easyPin } from "@/lib/pin";
import { phoneFromEmail } from "@/lib/phone";
import { haptic } from "@/lib/haptic";
import PinBoxes from "../login/PinBoxes";
import { setMyPin } from "../login/pin-actions";

const inputClass =
  "min-h-14 w-full rounded-2xl border-[1.5px] border-line bg-white px-4 pr-13 text-base outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/12";

/**
 * Sets a new password for the signed-in account. Reached from the password-reset email (the link
 * signs the user in through /auth/callback first) or from the Account page. A mobile-number account
 * sets a 6-digit login PIN here instead (one made with a password becomes a PIN account).
 */
export default function ResetPasswordPage() {
  const t = useT();
  const router = useRouter();
  // null until the session is read: then whether this is a mobile-number account.
  const [phone, setPhone] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void createClient()
      .auth.getSession()
      .then(({ data }) => live && setPhone(phoneFromEmail(data.session?.user.email ?? "") ?? null))
      .catch(() => live && setPhone(null));
    return () => {
      live = false;
    };
  }, []);
  const [pin, setPin] = useState("");
  const [pinAgain, setPinAgain] = useState("");
  const [pinStep, setPinStep] = useState<"set" | "again">("set");
  const [shake, setShake] = useState(false);

  async function pinDone(v: string) {
    setError("");
    if (pinStep === "set") {
      if (easyPin(v)) {
        setPin("");
        setShake(true);
        return setError(t("এই PIN সহজে আন্দাজ করা যায় (যেমন ১২৩৪৫৬)। অন্য একটা দিন।", "That PIN is easy to guess (like 123456). Choose another."));
      }
      return setPinStep("again");
    }
    if (v !== pin) {
      setPin("");
      setPinAgain("");
      setPinStep("set");
      setShake(true);
      haptic("error");
      return setError(t("দুটো PIN মেলেনি। আবার দিন।", "The PINs didn't match. Try again."));
    }
    setSaving(true);
    const res = await setMyPin(v).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      setPin("");
      setPinAgain("");
      setPinStep("set");
      setShake(true);
      haptic("error");
      return setError(res?.message || t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
    }
    haptic("success");
    setDone(true);
  }
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 6)
      return setError(
        t(
          "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।",
          "Password must be at least 6 characters.",
        ),
      );
    if (password !== again)
      return setError(t("দুটো পাসওয়ার্ড মেলেনি।", "The passwords don't match."));
    setSaving(true);
    const { error: err } = await createClient().auth.updateUser({ password });
    setSaving(false);
    if (err) {
      setError(
        err.code === "same_password"
          ? t(
              "নতুন পাসওয়ার্ড আগেরটার চেয়ে আলাদা দিন।",
              "Choose a password different from the old one.",
            )
          : err.code === "weak_password"
            ? t("পাসওয়ার্ড আরও শক্ত দিন।", "Choose a stronger password.")
            : err.code === "reauthentication_needed" || err.status === 401
              ? t(
                  "নিরাপত্তার জন্য লগআউট করে আবার লগইন করুন, তারপর চেষ্টা করুন।",
                  "For safety, log out and in again, then try.",
                )
              : t(
                  "হয়নি। আবার চেষ্টা করুন।",
                  "That didn't work. Please try again.",
                ),
      );
      return;
    }
    setDone(true);
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center sm:static sm:min-h-dvh sm:px-4 sm:py-5">
      <main className="no-scrollbar login-screen relative flex h-full w-full flex-col overflow-y-auto px-6 pt-6 pb-8 sm:h-212.5 sm:max-h-[92vh] sm:w-105 sm:rounded-[2.6rem] sm:border-8 sm:border-slate-900 sm:shadow-2xl">
        <button
          type="button"
          onClick={() => router.replace("/")}
          aria-label={t("হোমে যান", "Go home")}
          className="-ml-2.5 flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-black/5"
        >
          <ArrowLeft className="h-5.5 w-5.5" aria-hidden="true" />
        </button>
        <h1 className="mt-4 text-[22px] font-bold">
          {phone ? t("নতুন লগইন PIN", "New login PIN") : t("নতুন পাসওয়ার্ড", "New password")}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {phone
            ? t("এরপর থেকে মোবাইল নম্বর আর এই ৬ সংখ্যার PIN দিয়ে লগইন করবেন।", "From now on you'll log in with your mobile number and this 6-digit PIN.")
            : t(
                "এরপর থেকে এই পাসওয়ার্ড দিয়ে লগইন করবেন।",
                "You'll log in with this password from now on.",
              )}
        </p>

        {phone === undefined ? null : done ? (
          <div className="mt-7 flex flex-col gap-5">
            <p
              role="status"
              className="rounded-2xl bg-[#e3f1ea] px-4 py-3 text-sm font-semibold text-[#0b6b4a]"
            >
              {phone ? t("PIN ঠিক করা হয়েছে।", "Your PIN has been set.") : t("পাসওয়ার্ড বদলানো হয়েছে।", "Your password has been changed.")}
            </p>
            <button
              type="button"
              onClick={() => {
                router.replace("/");
                router.refresh();
              }}
              className="flex min-h-14 w-full items-center justify-center rounded-full bg-brand px-5 text-[17px] font-semibold text-white"
            >
              {t("হোমে যান", "Go home")}
            </button>
          </div>
        ) : phone ? (
          <div className="mt-8 flex flex-col gap-2.5">
            <span className="pl-1 text-sm font-semibold text-muted">
              {pinStep === "again" ? t("মিলিয়ে দেখতে আবার দিন", "Once more, to check") : t("৬ সংখ্যার নতুন PIN", "A new 6-digit PIN")}
            </span>
            <PinBoxes
              key={pinStep}
              id="new-pin"
              label={t("নতুন PIN", "New PIN")}
              value={pinStep === "again" ? pinAgain : pin}
              onChange={pinStep === "again" ? setPinAgain : setPin}
              onDone={(v) => void pinDone(v)}
              shaking={shake}
              onShaken={() => setShake(false)}
              disabled={saving}
              autoFocus
              autoComplete="new-password"
            />
            {error && (
              <p role="alert" className="mt-3 text-sm text-[#c2432b]">
                {error}
              </p>
            )}
            {saving && <p className="mt-3 text-sm text-muted">{t("সেভ হচ্ছে…", "Saving…")}</p>}
          </div>
        ) : (
          <form
            onSubmit={submit}
            className="mt-7 flex flex-col gap-5"
            noValidate
          >
            <div className="flex flex-col gap-2">
              <label htmlFor="new-password" className="text-sm font-semibold">
                {t("নতুন পাসওয়ার্ড", "New password")}
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder={t("কমপক্ষে ৬ অক্ষর", "At least 6 characters")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={
                    show
                      ? t("পাসওয়ার্ড লুকান", "Hide password")
                      : t("পাসওয়ার্ড দেখুন", "Show password")
                  }
                  className="absolute inset-y-0 right-1.5 flex w-11 items-center justify-center text-muted hover:text-foreground"
                >
                  {show ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label
                htmlFor="new-password-again"
                className="text-sm font-semibold"
              >
                {t("আবার লিখুন", "Type it again")}
              </label>
              <input
                id="new-password-again"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={again}
                onChange={(e) => setAgain(e.target.value)}
                className={inputClass}
              />
            </div>

            {error && (
              <p role="alert" className="-mb-2 text-sm text-[#c2432b]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="mt-1 flex min-h-14 w-full items-center justify-center rounded-full bg-brand px-5 text-[17px] font-semibold text-white shadow-[0_10px_24px_rgba(18,128,90,0.22)] transition disabled:opacity-60"
            >
              {saving
                ? t("সেভ হচ্ছে…", "Saving…")
                : t("পাসওয়ার্ড সেভ করুন", "Save password")}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
