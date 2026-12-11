"use client";

import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/components/LangProvider";
import { createClient } from "@/lib/supabase/client";

const inputClass =
  "min-h-14 w-full rounded-2xl border-[1.5px] border-line bg-white px-4 pr-13 text-base outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/12";

/**
 * Sets a new password for the signed-in account. Reached from the password-reset email (the link
 * signs the user in through /auth/callback first) or from the Account page.
 */
export default function ResetPasswordPage() {
  const t = useT();
  const router = useRouter();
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
      <main className="no-scrollbar relative flex h-full w-full flex-col overflow-y-auto bg-shell px-6 pt-6 pb-8 sm:h-212.5 sm:max-h-[92vh] sm:w-105 sm:rounded-[2.6rem] sm:border-8 sm:border-slate-900 sm:shadow-2xl">
        <button
          type="button"
          onClick={() => router.replace("/")}
          aria-label={t("হোমে যান", "Go home")}
          className="-ml-2.5 flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-black/5"
        >
          <ArrowLeft className="h-5.5 w-5.5" aria-hidden="true" />
        </button>
        <h1 className="mt-4 text-[22px] font-bold">
          {t("নতুন পাসওয়ার্ড", "New password")}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {t(
            "এরপর থেকে এই পাসওয়ার্ড দিয়ে লগইন করবেন।",
            "You'll log in with this password from now on.",
          )}
        </p>

        {done ? (
          <div className="mt-7 flex flex-col gap-5">
            <p
              role="status"
              className="rounded-2xl bg-[#e3f1ea] px-4 py-3 text-sm font-semibold text-[#0b6b4a]"
            >
              {t("পাসওয়ার্ড বদলানো হয়েছে।", "Your password has been changed.")}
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
