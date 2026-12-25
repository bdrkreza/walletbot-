"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowBigUp, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Fingerprint, Mail, Smartphone } from "lucide-react";
import AppLogo from "@/components/AppLogo";
import { useLang, useT } from "@/components/LangProvider";
import SilentUpdate from "@/components/SilentUpdate";
import { versionLabel } from "@/lib/app-version";
import { requestPhoneReset } from "./actions";
import { createClient } from "@/lib/supabase/client";
import { passkeyError, passkeySupported } from "@/lib/passkey";
import { LEGACY_PHONE_EMAIL_DOMAIN, normalizePhone, phoneToEmail } from "@/lib/phone";
import { haptic } from "@/lib/haptic";
import type { Session } from "@supabase/supabase-js";
import LoginWait from "./LoginWait";
import GoogleSheetButton from "./GoogleSheetButton";
import { wipeLocalCopies } from "@/lib/local-db-wipe";
import { forgetScreens, rememberHanded } from "@/lib/remembered-screens";

/** Longest the welcome (its orbits turning) waits for Home's figures before going to Home anyway. */
const HOME_WAIT_MS = 5000;

/** Fetches Home's figures for the account just signed in and keeps them (lib/remembered-screens). */
async function handHome(me: string) {
  try {
    // The kept screens belong to this account from now on (the login page wiped the last one's).
    localStorage.setItem("walletbot:me", me);
    const res = await fetch("/api/warm?s=home", { cache: "no-store" });
    if (!res.ok) return;
    const body = (await res.json()) as { owner?: string; screens?: Record<string, unknown> };
    if (body.owner === me && body.screens) rememberHanded(me, body.screens);
  } catch {
    // Home loads as usual.
  }
}

/** The kinds of spending on their orbits round the wallet on the first screen: name, colour, and
 *  where on which orbit (degrees clockwise from the top, the orbit's radius). */
const LOGIN_CHIPS: [string, string, string, number, number][] = [
  ["খাবার", "Food", "#f47230", -38, 155],
  ["বাজার", "Groceries", "#257de0", 52, 155],
  ["যাতায়াত", "Transport", "#8b5cf6", 250, 95],
  ["বেতন", "Salary", "#12805a", 118, 155],
  ["বিল", "Bills", "#e11d48", 190, 155],
];
/** The centre of the orbits in the 390 x 382 picture. */
const ORBIT_X = 195;
const ORBIT_Y = 186;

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

function LoginCard({ error }: { error: string | null }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  // Whoever is here is signed out: no account's entries stay kept on this phone (lib/local-db).
  useEffect(() => {
    void wipeLocalCopies();
    forgetScreens();
  }, []);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(error === "auth");
  const denied = error === "denied" && !failed;
  const resetExpired = error === "reset";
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
  // The wait after "Log in": the wallet with its turning orbits, then the welcome (LoginWait).
  const [stage, setStage] = useState<"wait" | "done" | null>(null);
  const [slow, setSlow] = useState(false);
  const [welcomeName, setWelcomeName] = useState("");
  // A wrong password shakes the password field once.
  const [shaking, setShaking] = useState(false);

  /**
   * The account is open: greet the person on the wallet and go home at once. The greeting stays
   * on screen while Home loads (this screen is only replaced when Home is ready), so it costs no
   * time of its own. No refresh after it: pages like Home are never kept in the router's cache, so
   * the move already fetches them fresh with the new session, and a refresh only asked again.
   */
  function finishLogin(session: Session) {
    const full = String(session.user.user_metadata?.full_name ?? "").trim();
    setWelcomeName(full.split(/\s+/)[0] ?? "");
    setStage("done");
    haptic("success");
    // While the welcome shows, Home's figures are fetched and kept, so Home opens drawn rather
    // than as its loading shape; given up after HOME_WAIT_MS, when Home simply loads as usual.
    void Promise.race([handHome(session.user.id), new Promise((done) => setTimeout(done, HOME_WAIT_MS))]).then(() => router.replace("/"));
  }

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
    // The wallet takes the screen while the password is checked; a slow network is said.
    document.querySelector("main.login-screen")?.scrollTo({ top: 0 });
    setSlow(false);
    setStage("wait");
    // Home is not fetched ahead here: asked before the session exists, it would only be the way
    // back to this login screen.
    const started = Date.now();
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    /**
     * It didn't work: back to the form, with a buzz and the password field shaking. A refusal back
     * very fast still lets the wallet be seen for a moment, rather than flash. (Success waits for
     * nothing: the welcome shows while Home loads.)
     */
    const fail = async (msg: string) => {
      const left = 400 - (Date.now() - started);
      if (left > 0) await new Promise((r) => setTimeout(r, left));
      setStage(null);
      setFormError(msg);
      setShaking(true);
      haptic("error");
      setLoading(false);
    };
    const supabase = createClient();
    const creds = { email: loginEmail, password };
    const legacy = method === "phone" && normalizedPhone ? phoneToEmail(normalizedPhone, LEGACY_PHONE_EMAIL_DOMAIN) : null;
    const signUp = (email: string) =>
      supabase.auth.signUp({ email, password, options: { data: { full_name: fullName.trim().slice(0, 60) } } });
    const attempt = async () => {
      let res = mode === "login" ? await supabase.auth.signInWithPassword(creds) : await signUp(loginEmail);
      // A phone account made before its address moved: log in with the old address.
      if (mode === "login" && legacy && res.error?.code === "invalid_credentials") {
        res = await supabase.auth.signInWithPassword({ email: legacy, password });
      }
      // The new address refused by Supabase: fall back to the old one, so signing up still works.
      if (mode === "signup" && legacy && res.error?.code === "email_address_invalid") res = await signUp(legacy);
      return res;
    };
    let res: Awaited<ReturnType<typeof attempt>>;
    try {
      res = await attempt();
    } catch {
      // No answer at all (offline): never leave the wallet turning for good.
      clearTimeout(slowTimer);
      await fail(t("হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "That didn't work. Check the internet and try again."));
      return;
    }
    clearTimeout(slowTimer);
    const { data, error } = res;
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
      await fail(msg);
      return;
    }
    if (!data.session) {
      // Email confirmation is still on in Supabase, or it is already registered.
      await fail(
        t(
          "অ্যাকাউন্ট তৈরি হয়নি। লগইন করে দেখুন, অথবা Supabase-এ Confirm email বন্ধ করুন।",
          "The account wasn't created. Try logging in, or turn off Confirm email in Supabase.",
        ),
      );
      return;
    }
    finishLogin(data.session);
  }

  async function signInWithGoogle() {
    setLoading(true);
    setFailed(false);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      // Google's page in the app's language.
      options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { hl: lang } },
    });
    if (error) {
      setFailed(true);
      setLoading(false);
    }
  }

  // Each try with Google's sheet needs a new nonce (GoogleSheetButton is set up again).
  const [sheetTry, setSheetTry] = useState(0);
  /** An account chosen in Google's sheet: its token opens the session here, with no trip away. */
  async function signInWithGoogleToken(token: string, nonce: string) {
    setLoading(true);
    setFailed(false);
    setSlow(false);
    setStage("wait");
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    const { data, error } = await createClient()
      .auth.signInWithIdToken({ provider: "google", token, nonce })
      .catch(() => ({ data: null, error: true }));
    clearTimeout(slowTimer);
    if (error || !data?.session) {
      setStage(null);
      setFailed(true);
      setLoading(false);
      setSheetTry((n) => n + 1);
      haptic("error");
      return;
    }
    finishLogin(data.session);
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
    finishLogin(data.session);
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
        {stage && <LoginWait stage={stage} slow={slow} name={welcomeName} />}
        {/* The wallet with the kinds of spending the app sorts into on orbits round it, each with a
            trail of light in its own colour behind it. The
            picture is drawn once at 390 x 382 and scaled to the room the screen has (--k,
            globals.css), so the buttons fit without scrolling on a short phone. */}
        <div aria-hidden="true" className="login-hero relative w-full">
          <div className="login-stage">
            <span className="login-halo absolute top-[-24px] left-[-15px] h-105 w-105 rounded-full" />
            <span className="login-ring absolute top-[91px] left-[100px] h-[190px] w-[190px] rounded-full border-dashed" />
            <span className="login-ring absolute top-[31px] left-10 h-[310px] w-[310px] rounded-full" />
            {LOGIN_CHIPS.map(([, en, color, angle, r]) => (
              <span
                key={en}
                className="login-trail absolute rounded-full"
                style={{
                  left: ORBIT_X - r,
                  top: ORBIT_Y - r,
                  width: r * 2,
                  height: r * 2,
                  "--to": `${angle}deg`,
                  "--c": color,
                } as CSSProperties}
              />
            ))}
            <div className="absolute top-[140px] left-[149px] flex h-23 w-23 items-center justify-center rounded-[1.6rem] bg-brand shadow-[0_16px_34px_rgba(18,128,90,0.3)]">
              <AppLogo size={46} />
            </div>
            {LOGIN_CHIPS.map(([bn, en, color, angle, r]) => (
              <span
                key={en}
                className={`absolute flex -translate-y-1/2 items-center gap-2 rounded-full bg-white py-1.5 pr-3.25 pl-2.5 text-sm font-semibold whitespace-nowrap shadow-[0_6px_16px_rgba(15,23,42,0.08)] ${
                  r < 155 ? "-translate-x-[80%]" : "-translate-x-1/2"
                }`}
                style={{
                  left: Math.round(ORBIT_X + r * Math.sin((angle * Math.PI) / 180)),
                  top: Math.round(ORBIT_Y - r * Math.cos((angle * Math.PI) / 180)),
                }}
              >
                <span className="h-2.75 w-2.75 rounded-full" style={{ background: color }} />
                {t(bn, en)}
              </span>
            ))}
          </div>
        </div>

        <h1 className="login-title text-3xl leading-tight font-bold">{t("My Wallet-এ স্বাগতম", "Welcome to My Wallet")}</h1>
        <p className="mt-3 max-w-75 text-base leading-relaxed text-muted">
          {t(
            "কথা বলুন বা লিখুন, খরচ নিজে নিজেই ক্যাটাগরিতে সাজানো হবে।",
            "Speak or type, and your spending is sorted into categories for you.",
          )}
        </p>

        <div className="mt-auto flex w-full flex-col gap-3 pt-6">
          {loginError}
          <GoogleSheetButton
            lang={lang}
            attempt={sheetTry}
            onToken={(token, nonce) => void signInWithGoogleToken(token, nonce)}
            fallback={
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={loading}
                className="login-btn flex min-h-14 w-full items-center justify-center gap-3 rounded-full bg-brand px-5 text-[17px] font-semibold text-white transition disabled:opacity-60"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
                  <GoogleLogo />
                </span>
                {loading ? t("অপেক্ষা করুন…", "Please wait…") : t("Google দিয়ে চালিয়ে যান", "Continue with Google")}
              </button>
            }
          />
          <button
            type="button"
            onClick={() => openForm("login")}
            disabled={loading}
            className="login-btn flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-line bg-white px-5 text-[17px] font-semibold transition hover:bg-shell disabled:opacity-60"
          >
            <Smartphone className="h-5 w-5 text-brand" aria-hidden="true" />
            {t("মোবাইল নম্বর বা ইমেইল দিয়ে", "Use mobile number or email")}
          </button>
          {canPasskey && (
            <button
              type="button"
              onClick={signInWithPasskey}
              disabled={loading}
              className="login-btn flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-line bg-white px-5 text-[17px] font-semibold transition hover:bg-shell disabled:opacity-60"
            >
              <Fingerprint className="h-5 w-5 text-brand" aria-hidden="true" />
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
            className="min-h-11 text-[15px] font-semibold text-brand disabled:opacity-60"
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
      {stage && <LoginWait stage={stage} slow={slow} name={welcomeName} />}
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
          <div className={`relative ${shaking ? "login-shake" : ""}`} onAnimationEnd={() => setShaking(false)}>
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
              className="self-end text-[13px] font-semibold text-brand underline-offset-2 hover:underline disabled:opacity-60"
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
            className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-[#e3e8e5] bg-white text-brand shadow-[0_1px_2px_rgba(15,23,42,0.05),0_6px_16px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 disabled:opacity-60"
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

const noSubscribe = () => () => {};

/**
 * The login card, drawn into the page itself so it shows the moment the page does (after logging
 * out, say), never an empty screen of the background's colour while the scripts load: it used to
 * read the address through useSearchParams, which leaves it out of the page until then. The
 * address's `error` (a failed Google sign-in, a refused account, an expired reset link) is read
 * once the page runs; the card starts again with it only when there is one.
 */
function LoginCardFor() {
  const search = useSyncExternalStore(noSubscribe, () => location.search, () => "");
  const error = new URLSearchParams(search).get("error");
  return <LoginCard key={error ?? ""} error={error} />;
}

export default function LoginPage() {
  return (
    // The same shell as the app: pinned to the screen on phones, a phone frame on bigger screens.
    // Login has a soft green background of its own (BARS.login, so the status bar matches); the
    // dark theme gives it the app's own dark. "login-screen" lets what is inside measure the room it has (the phone's
    // screen, or the frame on a wide one).
    <div className="fixed inset-0 flex items-center justify-center sm:static sm:min-h-dvh sm:px-4 sm:py-5">
      <main className="no-scrollbar relative flex h-full w-full flex-col items-center overflow-y-auto login-screen overscroll-y-contain bg-[#e3f2ec] px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:h-212.5 sm:max-h-[92vh] sm:w-105 sm:rounded-[2.6rem] sm:border-8 sm:border-slate-900 sm:shadow-2xl">
        <SilentUpdate />
        <LoginCardFor />
        <VersionNote />
      </main>
    </div>
  );
}
