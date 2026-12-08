"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useT } from "@/components/LangProvider";
import { createClient } from "@/lib/supabase/client";
import { normalizePhone, phoneToEmail } from "@/lib/phone";

function LoginCard() {
  const params = useSearchParams();
  const router = useRouter();
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(params.get("error") === "auth");
  const denied = params.get("error") === "denied" && !failed;

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");

  async function submitPhone(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const id = phone.trim();
    let loginEmail: string;
    if (id.includes("@")) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id)) {
        setFormError(t("সঠিক ইমেইল দিন।", "Enter a valid email."));
        return;
      }
      loginEmail = id.toLowerCase();
    } else {
      const normalized = normalizePhone(id);
      if (!normalized) {
        setFormError(
          t("সঠিক ইমেইল বা মোবাইল নম্বর দিন (যেমন 017XXXXXXXX)।", "Enter a valid email or mobile number (e.g. 017XXXXXXXX)."),
        );
        return;
      }
      loginEmail = phoneToEmail(normalized);
    }
    if (mode === "signup" && !fullName.trim()) {
      setFormError(t("আপনার নাম দিন।", "Enter your name."));
      return;
    }
    if (password.length < 6) {
      setFormError(t("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।", "Password must be at least 6 characters."));
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const creds = { email: loginEmail, password };
    const { data, error } =
      mode === "login"
        ? await supabase.auth.signInWithPassword(creds)
        : await supabase.auth.signUp({
            ...creds,
            options: { data: { full_name: fullName.trim().slice(0, 60) } },
          });
    if (error) {
      const msg =
        error.code === "invalid_credentials"
          ? t("ইমেইল/নম্বর বা পাসওয়ার্ড ভুল।", "Wrong email/number or password.")
          : error.code === "user_already_exists"
            ? t("এই ইমেইল/নম্বরে আগেই অ্যাকাউন্ট আছে। লগইন করুন।", "There's already an account with this email/number. Please log in.")
            : error.code === "over_email_send_rate_limit"
              ? t(
                  "Supabase-এ Confirm email চালু আছে। Dashboard → Authentication → Sign In / Providers এ এটি বন্ধ করে Save করুন।",
                  "Confirm email is on in Supabase. Turn it off in Dashboard → Authentication → Sign In / Providers and click Save.",
                )
              : error.code === "weak_password"
              ? t("পাসওয়ার্ড আরও শক্ত দিন।", "Choose a stronger password.")
              : t("হয়নি। আবার চেষ্টা করুন।", "That didn't work. Please try again.");
      setFormError(msg);
      setLoading(false);
      return;
    }
    if (!data.session) {
      // Email confirmation is still on in Supabase, or it is already registered.
      setFormError(
        t(
          "অ্যাকাউন্ট তৈরি হয়নি। লগইন করে দেখুন, অথবা Supabase-এ Confirm email বন্ধ করুন।",
          "The account wasn't created. Try logging in, or turn off Confirm email in Supabase.",
        ),
      );
      setLoading(false);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  async function signInWithGoogle() {
    setLoading(true);
    setFailed(false);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setFailed(true);
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm rounded-3xl border border-line bg-card p-8 shadow-sm">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand">
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2z" />
          <path d="M4 7l11-3v3M16 14h2" />
        </svg>
      </div>

      <h1 className="text-3xl font-bold">My Wallet</h1>
      <p className="mt-2 text-muted">
        {t(
          "কথা বলুন বা লিখুন, হিসাব নিজে নিজে ক্যাটাগরি অনুযায়ী লেখা হবে।",
          "Speak or type, and your spending is sorted into categories for you.",
        )}
      </p>

      <form onSubmit={submitPhone} className="mt-8 space-y-3">
        <div className="grid grid-cols-2 rounded-full border border-line p-1 text-sm font-semibold">
          {(["login", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setFormError("");
              }}
              className={`min-h-10 rounded-full transition ${mode === m ? "bg-brand text-white" : "text-muted"}`}
            >
              {m === "login" ? t("লগইন", "Log in") : t("সাইন আপ", "Sign up")}
            </button>
          ))}
        </div>
        {mode === "signup" && (
          <input
            type="text"
            autoComplete="name"
            placeholder={t("আপনার নাম", "Your name")}
            aria-label={t("আপনার নাম", "Your name")}
            value={fullName}
            maxLength={60}
            onChange={(e) => setFullName(e.target.value)}
            className="min-h-12 w-full rounded-2xl border border-line bg-white px-4 outline-none focus:border-brand"
          />
        )}
        <input
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          placeholder={t("ইমেইল বা মোবাইল নম্বর", "Email or mobile number")}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="min-h-12 w-full rounded-2xl border border-line bg-white px-4 outline-none focus:border-brand"
        />
        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            placeholder={t("পাসওয়ার্ড", "Password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-12 w-full rounded-2xl border border-line bg-white px-4 pr-12 outline-none focus:border-brand"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? t("পাসওয়ার্ড লুকান", "Hide password") : t("পাসওয়ার্ড দেখুন", "Show password")}
            className="absolute inset-y-0 right-1 flex w-11 items-center justify-center text-muted hover:text-foreground"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {showPassword ? (
                <>
                  <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19M14.12 14.12a3 3 0 11-4.24-4.24" />
                  <path d="M1 1l22 22" />
                </>
              ) : (
                <>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              )}
            </svg>
          </button>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="min-h-12 w-full rounded-full bg-brand px-5 font-semibold text-white transition disabled:opacity-60"
        >
          {loading
            ? t("অপেক্ষা করুন…", "Please wait…")
            : mode === "login"
              ? t("লগইন করুন", "Log in")
              : t("অ্যাকাউন্ট খুলুন", "Create account")}
        </button>
        {formError && (
          <p role="alert" className="text-sm text-[#c2432b]">
            {formError}
          </p>
        )}
      </form>

      <div className="my-5 flex items-center gap-3 text-sm text-muted">
        <span className="h-px flex-1 bg-line" />
        {t("অথবা", "or")}
        <span className="h-px flex-1 bg-line" />
      </div>

      <button
        onClick={signInWithGoogle}
        disabled={loading}
        className="flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-line bg-white px-5 font-semibold transition hover:bg-background disabled:opacity-60"
      >
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
          <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 019.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
        </svg>
        {loading ? t("অপেক্ষা করুন…", "Please wait…") : t("Google দিয়ে লগইন করুন", "Continue with Google")}
      </button>

      {denied ? (
        <p role="alert" className="mt-4 text-sm text-[#c2432b]">
          {t("এই Google অ্যাকাউন্টের অনুমতি নেই। অন্য অ্যাকাউন্ট দিয়ে চেষ্টা করুন।", "This Google account isn't allowed. Try another account.")}
        </p>
      ) : (
        failed && (
          <p role="alert" className="mt-4 text-sm text-[#c2432b]">
            {t("লগইন হয়নি। আবার চেষ্টা করুন।", "Couldn't log in. Please try again.")}
          </p>
        )
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense>
        <LoginCard />
      </Suspense>
    </main>
  );
}
