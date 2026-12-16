"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowBigUp, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Fingerprint, Mail, Smartphone } from "lucide-react";
import AppLogo from "@/components/AppLogo";
import { useLang, useT } from "@/components/LangProvider";
import UpdateNotice from "@/components/UpdateNotice";
import { versionLabel } from "@/lib/app-version";
import { haptic } from "@/lib/haptic";
import { requestPhoneReset } from "./actions";
import { createClient } from "@/lib/supabase/client";
import { passkeyError, passkeySupported } from "@/lib/passkey";
import { LEGACY_PHONE_EMAIL_DOMAIN, normalizePhone, phoneToEmail } from "@/lib/phone";

function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
      <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 019.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** The number typed after +880: "1712345678" or, out of habit, "01712345678". */
function normalizeLocalPhone(input: string): string | null {
  const v = input.trim();
  return normalizePhone(v) ?? normalizePhone(`0${v}`);
}

function BangladeshFlag() {
  return (
    <span className="relative inline-block h-3 w-4.5 rounded-xs bg-[#006a4e]" aria-hidden="true">
      <span className="absolute top-0.5 left-1.25 h-2 w-2 rounded-full bg-[#f42a41]" />
    </span>
  );
}

const inputClass =
  "min-h-13 w-full rounded-2xl border-[1.5px] border-line bg-white px-4 text-base outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/12";

function LoginCard() {
  const params = useSearchParams();
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(params.get("error") === "auth");
  const denied = params.get("error") === "denied" && !failed;
  const resetExpired = params.get("error") === "reset";
  // A password-reset email was asked for (shown instead of the form's error).
  const [resetSent, setResetSent] = useState(false);
  // For a phone number: what the server said (the same whether or not it has a recovery email).
  /** What the reset answer says: where the link went, or why none went ("info": nothing sent). */
  const [resetNote, setResetNote] = useState<{ body: ReactNode; info?: boolean } | null>(null);

  // "choose" is the first screen (Google first); "form" is phone/email with a password.
  // A reset link that failed opens straight on the email form, to ask for a new one.
  const [view, setView] = useState<"choose" | "form">(resetExpired ? "form" : "choose");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [formError, setFormError] = useState("");
  // The form asks for a mobile number (after a fixed +880) or, if chosen, an email.
  const [method, setMethod] = useState<"phone" | "email">(resetExpired ? "email" : "phone");

  const normalizedPhone = method === "phone" ? normalizeLocalPhone(phone) : null;
  const canPasskey = useSyncExternalStore(
    () => () => {},
    passkeySupported,
    () => false,
  );
  const [passkeyMsg, setPasskeyMsg] = useState("");
  // The lamp on the first screen: on when the screen opens, switched by its cord.
  const [lampOn, setLampOn] = useState(true);

  async function submitPhone(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const id = phone.trim();
    let loginEmail: string;
    if (method === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id)) {
        setFormError(t("সঠিক ইমেইল দিন।", "Enter a valid email."));
        return;
      }
      loginEmail = id.toLowerCase();
    } else {
      if (!normalizedPhone) {
        setFormError(t("সঠিক মোবাইল নম্বর দিন (যেমন 1712345678)।", "Enter a valid mobile number (e.g. 1712345678)."));
        return;
      }
      loginEmail = phoneToEmail(normalizedPhone);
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
    const legacy = method === "phone" && normalizedPhone ? phoneToEmail(normalizedPhone, LEGACY_PHONE_EMAIL_DOMAIN) : null;
    const signUp = (email: string) =>
      supabase.auth.signUp({ email, password, options: { data: { full_name: fullName.trim().slice(0, 60) } } });
    let { data, error } = mode === "login" ? await supabase.auth.signInWithPassword(creds) : await signUp(loginEmail);
    // A phone account made before its address moved: log in with the old address.
    if (mode === "login" && legacy && error?.code === "invalid_credentials") {
      ({ data, error } = await supabase.auth.signInWithPassword({ email: legacy, password }));
    }
    // The new address refused by Supabase: fall back to the old one, so signing up still works.
    if (mode === "signup" && legacy && error?.code === "email_address_invalid") ({ data, error } = await signUp(legacy));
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

  /** A passkey added on the account page: the phone's fingerprint or face unlock, no password. */
  async function signInWithPasskey() {
    setLoading(true);
    setFailed(false);
    setPasskeyMsg("");
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPasskey();
    if (error || !data?.session) {
      setPasskeyMsg(
        passkeyError(error, t) ??
          t("পাসকি পাওয়া যায়নি? আগে লগইন করে অ্যাকাউন্ট পাতা থেকে পাসকি যোগ করুন।", "No passkey? Log in once, then add one on the account page."),
      );
      setLoading(false);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  /**
   * Emails a link to set a new password. An email account gets it at its own address (whether
   * that has an account is not said); a phone account at its recovery email, which the answer
   * shows masked (each connection may look up only so many numbers an hour).
   */
  async function forgotPassword() {
    setFormError("");
    setResetSent(false);
    setResetNote(null);
    if (method === "phone") {
      // A phone account's reset link goes to its recovery email, if one was added.
      if (!normalizedPhone) {
        setFormError(t("সঠিক মোবাইল নম্বর দিন (যেমন 1712345678)।", "Enter a valid mobile number (e.g. 1712345678)."));
        return;
      }
      setLoading(true);
      const res = await requestPhoneReset(normalizedPhone).catch(() => null);
      setLoading(false);
      if (!res) return setFormError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
      if (!res.ok) return setFormError(res.message);
      setResetNote(
        res.noEmail || !res.sentTo
          ? { body: res.message, info: true }
          : {
              body:
                lang === "en" ? (
                  <>
                    A link to set a new password was sent to <b className="font-num break-all">{res.sentTo}</b>. Open the email and tap the link. Check Spam if you don&apos;t see it.
                  </>
                ) : (
                  <>
                    <b className="font-num break-all">{res.sentTo}</b>-এ পাসওয়ার্ড বদলানোর লিংক পাঠানো হয়েছে। ইমেইলটি খুলে লিংকে চাপুন। না পেলে Spam দেখুন।
                  </>
                ),
            },
      );
      setResetSent(true);
      return;
    }
    const email = phone.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError(t("যে ইমেইলে অ্যাকাউন্ট খুলেছিলেন সেটি লিখুন।", "Enter the email you signed up with."));
      return;
    }
    setLoading(true);
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setLoading(false);
    if (error) {
      setFormError(
        error.code === "over_email_send_rate_limit" || error.status === 429
          ? t("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।", "Too many tries. Please try again in a while.")
          : t("ইমেইল পাঠানো যায়নি। আবার চেষ্টা করুন।", "Couldn't send the email. Please try again."),
      );
      return;
    }
    // Typed by the user, so saying it tells nothing new; whether it has an account is not said.
    setResetNote({
      body:
        lang === "en" ? (
          <>
            If <b className="break-all">{email}</b> has an account, a link to set a new password was sent there. Open it in this browser on this phone. Check Spam if you don&apos;t see it.
          </>
        ) : (
          <>
            <b className="break-all">{email}</b>-এ অ্যাকাউন্ট থাকলে সেখানে পাসওয়ার্ড বদলানোর লিংক পাঠানো হয়েছে। ইমেইলটি এই ফোনের এই ব্রাউজারেই খুলুন। না পেলে Spam দেখুন।
          </>
        ),
    });
    setResetSent(true);
  }

  function openForm(m: "login" | "signup") {
    setMode(m);
    setFormError("");
    setView("form");
  }

  const loginError = denied ? (
    <p role="alert" className="text-center text-sm text-[#c2432b]">
      {t("এই অ্যাকাউন্ট দিয়ে অ্যাপটি ব্যবহারের অনুমতি নেই। অন্য অ্যাকাউন্ট দিয়ে চেষ্টা করুন।", "This account isn't allowed to use the app. Try another account.")}
    </p>
  ) : (
    failed && (
      <p role="alert" className="text-center text-sm text-[#c2432b]">
        {t("লগইন হয়নি। আবার চেষ্টা করুন।", "Couldn't log in. Please try again.")}
      </p>
    )
  );

  if (view === "choose") {
    return (
      <div className="flex w-full max-w-sm flex-1 animate-fade flex-col items-center text-center">
        {/* A desk lamp leans in from the left and lights the wallet. It is drawn from the screen's
            top left corner, and the wallet sits in its beam. Lamp, wallet and the gaps around them
            grow and shrink with the screen's height (--k, set in globals.css), so the buttons fit
            without scrolling on a short phone and the picture is not lost on a tall one. Its cord
            is a real switch: pull it and the light goes off, pull again and it comes back. */}
        <div data-lamp={lampOn ? "on" : "off"} className="login-hero relative flex w-full justify-center">
          <div className="login-stage pointer-events-none absolute -top-6 h-[35rem] overflow-hidden">
            <svg aria-hidden="true" width="640" height="560" viewBox="0 0 640 560" fill="none" className="login-lamp absolute top-0 max-w-none">
              <defs>
                <linearGradient id="login-beam" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="380">
                  <stop offset="0" stopColor="#2dd4bf" stopOpacity="0.4" />
                  <stop offset="0.45" stopColor="#10b981" stopOpacity="0.16" />
                  <stop offset="1" stopColor="#10b981" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="login-shade" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#3b5f5b" />
                  <stop offset="1" stopColor="#14292a" />
                </linearGradient>
                <filter id="login-soft" x="-20%" y="-5%" width="140%" height="110%">
                  <feGaussianBlur stdDeviation="5" />
                </filter>
                <filter id="login-glow" x="-150%" y="-150%" width="400%" height="400%">
                  <feGaussianBlur stdDeviation="8" />
                </filter>
              </defs>
              <g transform="translate(122 86) rotate(-29)">
                <polygon className="login-light" points="-42,0 42,0 175,420 -247,420" fill="url(#login-beam)" filter="url(#login-soft)" />
              </g>
              <path d="M-150 330 20 119 100 46" stroke="#22332f" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="20" cy="119" r="8" fill="#1b2a26" stroke="#3a4f48" strokeWidth="2" />
              <path d="M90 108v72" stroke="#3d8f86" strokeWidth="1.5" />
              <g transform="translate(122 86) rotate(-29)">
                <rect x="-9" y="-50" width="18" height="13" rx="3" fill="#22332f" />
                <path d="M-42 0A42 40 0 0 1 42 0Z" fill="url(#login-shade)" />
                <ellipse rx="42" ry="13" fill="#0f2a28" stroke="#3a4f48" strokeWidth="2.5" />
                <ellipse cy="2" rx="17" ry="8" fill="#35504b" />
                <g className="login-light">
                  <ellipse rx="42" ry="13" stroke="#5eead4" strokeWidth="2.5" />
                  <ellipse cy="4" rx="30" ry="14" fill="#99f6e4" filter="url(#login-glow)" />
                  <ellipse cy="2" rx="17" ry="8" fill="#ecfdf5" />
                </g>
              </g>
            </svg>
            <button
              type="button"
              onClick={() => {
                haptic("tap");
                setLampOn((on) => !on);
              }}
              aria-pressed={lampOn}
              aria-label={t("বাতির দড়ি: টানলে আলো জ্বলে বা নেভে", "Lamp cord: pull to turn the light on or off")}
              className="login-cord pointer-events-auto absolute flex h-11 w-11 items-center justify-center rounded-full transition active:translate-y-1"
            >
              <span className="login-ring h-3.5 w-3.5 rounded-full border-[2.5px] border-[#5eead4]" />
            </button>
          </div>
          <div className="relative">
            <div className="login-tile flex items-center justify-center">
              <AppLogo size={56} />
            </div>
            <span className="login-tag login-tag-in absolute -top-5 left-[55%]">
              {t("আয়", "Income")} <b className="font-num text-[#34d399]">+৳5,000</b>
            </span>
            <span className="login-tag login-tag-out absolute right-[58%] -bottom-5">
              {t("ব্যয়", "Expense")} <b className="font-num text-[#fb8a73]">−৳120</b>
            </span>
          </div>
        </div>

        {/* "relative" keeps the words above the beam, so the light falls behind them. */}
        <h1 className="login-title relative mt-[clamp(1.75rem,calc(100cqh-634px),5rem)] text-3xl leading-tight font-bold">{t("My Wallet-এ স্বাগতম", "Welcome to My Wallet")}</h1>
        <p className="relative mt-3 max-w-75 text-base leading-relaxed text-muted">
          {t(
            "কথা বলুন বা লিখুন, খরচ নিজে নিজেই ক্যাটাগরিতে সাজানো হবে।",
            "Speak or type, and your spending is sorted into categories for you.",
          )}
        </p>

        <div className="mt-auto flex w-full flex-col gap-3 pt-6">
          {loginError}
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={loading}
            className="login-btn login-go flex min-h-14 w-full items-center justify-center gap-3 rounded-full px-5 text-[17px] font-semibold text-white transition disabled:opacity-60"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0b1512]">
              <GoogleLogo />
            </span>
            {loading ? t("অপেক্ষা করুন…", "Please wait…") : t("Google দিয়ে চালিয়ে যান", "Continue with Google")}
          </button>
          <button
            type="button"
            onClick={() => openForm("login")}
            disabled={loading}
            className="login-btn flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-line bg-white px-5 text-[17px] font-semibold transition hover:bg-shell disabled:opacity-60"
          >
            <Smartphone className="h-5 w-5 text-[#34d399]" aria-hidden="true" />
            {t("মোবাইল নম্বর বা ইমেইল দিয়ে", "Use mobile number or email")}
          </button>
          {canPasskey && (
            <button
              type="button"
              onClick={signInWithPasskey}
              disabled={loading}
              className="login-btn flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-line bg-white px-5 text-[17px] font-semibold transition hover:bg-shell disabled:opacity-60"
            >
              <Fingerprint className="h-5 w-5 text-[#34d399]" aria-hidden="true" />
              {t("আঙুলের ছাপ / পাসকি দিয়ে", "Use fingerprint / passkey")}
            </button>
          )}
          {passkeyMsg && (
            <p role="alert" className="text-center text-sm text-[#c2432b]">
              {passkeyMsg}
            </p>
          )}
          <button
            type="button"
            onClick={() => openForm("signup")}
            disabled={loading}
            className="min-h-11 text-[15px] font-semibold text-[#34d399] disabled:opacity-60"
          >
            {t("নতুন? অ্যাকাউন্ট খুলুন", "New here? Create an account")}
          </button>
        </div>
      </div>
    );
  }

  function switchMethod() {
    setMethod((m) => (m === "phone" ? "email" : "phone"));
    setPhone("");
    setFormError("");
  }

  function readCapsLock(e: React.KeyboardEvent<HTMLInputElement>) {
    setCapsLock(e.getModifierState("CapsLock"));
  }

  const idLabel = method === "phone" ? t("মোবাইল নম্বর", "Mobile number") : t("ইমেইল", "Email");

  return (
    <div className="flex w-full max-w-sm flex-1 animate-fade flex-col">
      <button
        type="button"
        onClick={() => {
          setView("choose");
          setFormError("");
        }}
        aria-label={t("পেছনে যান", "Go back")}
        className="-ml-2.5 flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-black/5"
      >
        <ArrowLeft className="h-5.5 w-5.5" aria-hidden="true" />
      </button>

      <div className="mt-4 flex gap-7 border-b border-[#e3e8e5]">
        {(["login", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setFormError("");
            }}
            aria-pressed={mode === m}
            className={`-mb-px min-h-12 border-b-[3px] text-[22px] transition ${
              mode === m ? "border-brand font-bold text-foreground" : "border-transparent font-semibold text-[#6b7a73]"
            }`}
          >
            {m === "login" ? t("লগইন", "Log in") : t("সাইন আপ", "Sign up")}
          </button>
        ))}
      </div>

      <form onSubmit={submitPhone} className="mt-7 flex flex-col gap-5.5" noValidate>
        {mode === "signup" && (
          <div className="flex flex-col gap-2">
            <label htmlFor="login-name" className="text-sm font-semibold">
              {t("আপনার নাম", "Your name")}
            </label>
            <input
              id="login-name"
              type="text"
              autoComplete="name"
              value={fullName}
              maxLength={60}
              placeholder={t("যেমন: রেজাউল করিম", "e.g. Rezaul Karim")}
              onChange={(e) => setFullName(e.target.value)}
              className={`${inputClass} min-h-14`}
            />
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label htmlFor="login-id" className="text-sm font-semibold">
            {idLabel}
          </label>
          {method === "phone" ? (
            <div className="flex min-h-14 items-center rounded-2xl border-[1.5px] border-line bg-white transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/12">
              <span className="font-num flex items-center gap-1.5 self-stretch border-r border-line pr-3 pl-3.5 text-base font-bold">
                <BangladeshFlag />
                +880
              </span>
              <input
                id="login-id"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="1712345678"
                maxLength={14}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-describedby={normalizedPhone ? "login-id-ok" : undefined}
                className="font-num min-w-0 flex-1 bg-transparent px-3 text-[17px] font-medium outline-none focus-visible:outline-none"
              />
              {normalizedPhone && (
                <span className="mr-3 flex h-6.5 w-6.5 items-center justify-center rounded-full bg-brand" aria-hidden="true">
                  <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
                </span>
              )}
            </div>
          ) : (
            <input
              id="login-id"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              placeholder="name@example.com"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={`${inputClass} min-h-14`}
            />
          )}
          {normalizedPhone && (
            <span id="login-id-ok" className="text-[13px] font-semibold text-[#0b6b4a]">
              {t("নম্বর ঠিক আছে", "Number looks right")}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="login-password" className="text-sm font-semibold">
            {t("পাসওয়ার্ড", "Password")}
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder={mode === "signup" ? t("কমপক্ষে ৬ অক্ষর", "At least 6 characters") : t("আপনার পাসওয়ার্ড", "Your password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={readCapsLock}
              onKeyUp={readCapsLock}
              onBlur={() => setCapsLock(false)}
              aria-describedby={capsLock ? "login-caps" : undefined}
              className={`${inputClass} min-h-14 pr-13`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t("পাসওয়ার্ড লুকান", "Hide password") : t("পাসওয়ার্ড দেখুন", "Show password")}
              className="absolute inset-y-0 right-1.5 flex w-11 items-center justify-center text-muted hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
          {capsLock && (
            <span
              id="login-caps"
              className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#fff4dc] px-2.5 py-1 text-[13px] font-semibold text-[#7a4f00]"
            >
              <ArrowBigUp className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Caps Lock চালু আছে", "Caps Lock is on")}
            </span>
          )}
          {mode === "login" && (
            <button
              type="button"
              onClick={forgotPassword}
              disabled={loading}
              className="self-end text-[13px] font-semibold text-[#34d399] underline-offset-2 hover:underline disabled:opacity-60"
            >
              {t("পাসওয়ার্ড ভুলে গেছেন?", "Forgot password?")}
            </button>
          )}
        </div>

        {resetSent && (
          <p
            role="status"
            className={`-mb-2 rounded-2xl px-4 py-3 text-sm ${resetNote?.info ? "bg-[#fff4dc] text-[#7a4f00]" : "bg-[#e3f1ea] text-[#0b6b4a]"}`}
          >
            {resetNote?.body}
          </p>
        )}

        {(formError || resetExpired) && !resetSent && (
          <p role="alert" className="-mb-2 text-sm text-[#c2432b]">
            {!formError &&
              t(
                "পাসওয়ার্ড বদলানোর লিংকটি কাজ করেনি (মেয়াদ শেষ, বা অন্য ব্রাউজারে খোলা)। আবার \"পাসওয়ার্ড ভুলে গেছেন?\" চাপুন।",
                "The password link didn't work (expired, or opened in another browser). Tap \"Forgot password?\" again.",
              )}
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-1 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full bg-brand px-5 text-[17px] font-semibold text-white shadow-[0_10px_24px_rgba(18,128,90,0.22)] transition disabled:opacity-60"
        >
          {loading
            ? t("অপেক্ষা করুন…", "Please wait…")
            : mode === "login"
              ? t("লগইন করুন", "Log in")
              : t("অ্যাকাউন্ট খুলুন", "Create account")}
          {!loading && <ArrowRight className="h-5 w-5" aria-hidden="true" />}
        </button>
      </form>

      <div className="mt-auto flex flex-col items-center gap-4 pt-10">
        {loginError}
        <div className="flex w-full items-center gap-3 text-sm text-muted">
          <span className="h-px flex-1 bg-[#e3e8e5]" />
          {t("অথবা চালিয়ে যান", "Or continue with")}
          <span className="h-px flex-1 bg-[#e3e8e5]" />
        </div>
        <div className="flex gap-4">
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={loading}
            aria-label={t("Google দিয়ে চালিয়ে যান", "Continue with Google")}
            className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-[#e3e8e5] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_6px_16px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 disabled:opacity-60"
          >
            <GoogleLogo size={28} />
          </button>
          <button
            type="button"
            onClick={switchMethod}
            disabled={loading}
            aria-label={
              method === "phone"
                ? t("ইমেইল দিয়ে চালিয়ে যান", "Continue with email")
                : t("মোবাইল নম্বর দিয়ে চালিয়ে যান", "Continue with mobile number")
            }
            className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-[#e3e8e5] bg-white text-[#34d399] shadow-[0_1px_2px_rgba(15,23,42,0.05),0_6px_16px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 disabled:opacity-60"
          >
            {method === "phone" ? (
              <Mail className="h-6.5 w-6.5" aria-hidden="true" />
            ) : (
              <Smartphone className="h-6.5 w-6.5" aria-hidden="true" />
            )}
          </button>
        </div>
        <p className="text-sm text-muted">
          {method === "phone" ? t("Google বা ইমেইল দিয়ে", "With Google or email") : t("Google বা মোবাইল নম্বর দিয়ে", "With Google or mobile number")}
        </p>
      </div>
    </div>
  );
}

/** At the foot of every login step, as on the account page. */
function VersionNote() {
  const t = useT();
  return (
    <p className="shrink-0 pt-4 text-center text-[11px] text-slate-400">
      {t("ভার্সন", "Version")} {versionLabel()}
    </p>
  );
}

export default function LoginPage() {
  return (
    // The same shell as the app: pinned to the screen on phones, a phone frame on bigger screens.
    // Login is a night screen in either theme ("dark" on <main> gives it the dark theme's colours),
    // so the lamp's light shows; the status bar wears the same colour (BARS.night). "login-screen" lets
    // what is inside measure the room it has (the phone's screen, or the frame on a wide one).
    <div className="fixed inset-0 flex items-center justify-center sm:static sm:min-h-dvh sm:px-4 sm:py-5">
      <main className="no-scrollbar relative flex h-full w-full flex-col items-center overflow-y-auto login-screen overscroll-y-contain dark bg-[#07100e] px-6 text-foreground pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:h-212.5 sm:max-h-[92vh] sm:w-105 sm:rounded-[2.6rem] sm:border-8 sm:border-slate-900 sm:shadow-2xl">
        <UpdateNotice className="relative z-10 -mx-6 -mt-6 mb-4 self-stretch sm:rounded-t-[2rem]" />
        <Suspense>
          <LoginCard />
        </Suspense>
        <VersionNote />
      </main>
    </div>
  );
}
