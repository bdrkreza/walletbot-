"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowBigUp, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Fingerprint, LockKeyhole, Mail, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import LineInput from "@/components/LineInput";
import { useLang, useT } from "@/components/LangProvider";
import SilentUpdate from "@/components/SilentUpdate";
import { versionLabel } from "@/lib/app-version";
import { requestPhoneReset } from "./actions";
import { phoneKind, pinLogin, pinSignup, type PinResult } from "./pin-actions";
import PinBoxes, { PinField } from "./PinBoxes";
import { easyPin } from "@/lib/pin";
import { forgetPinPhone, rememberPinPhone, rememberedPinPhone } from "@/lib/pin-phone";
import { createClient } from "@/lib/supabase/client";
import { passkeyError, passkeySupported } from "@/lib/passkey";
import { LEGACY_PHONE_EMAIL_DOMAIN, normalizePhone, phoneToEmail } from "@/lib/phone";
import { haptic } from "@/lib/haptic";
import { useBackClose } from "@/lib/use-back-close";
import type { Session } from "@supabase/supabase-js";
import LoginWait, { WaitWords } from "./LoginWait";
import LoginHero from "./LoginHero";
import GoogleSheetButton from "./GoogleSheetButton";
import { wipeLocalCopies } from "@/lib/local-db-wipe";
import { forgetScreens, rememberHanded } from "@/lib/remembered-screens";

/** Longest the welcome (its orbits turning) waits for Home's figures before going to Home anyway. */
const HOME_WAIT_MS = 5000;
/** Shortest the welcome stays: the chips going round into the ring and the check (globals.css, .login-hero). */
const WELCOME_MS = 2000;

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

/** A way in on the first screen: a raised round button with its name under it. */
function RoundWay({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2.5">
      {children}
      <span className="text-[13px] font-semibold text-muted">{label}</span>
    </div>
  );
}

function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="soft-up flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
    >
      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

/** The clock, read in event handlers only (the compiler takes a bare Date.now() in the component for render work). */
const clock = () => Date.now();

/** Round buttons on the first screen: 76 px across. */
const ROUND = 76;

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

  // "choose" is the first screen (three round ways in); "phone" asks for the number, then "pin"
  // (an account with a PIN) or "newpin" (no account yet: a PIN is chosen to open one); "form" is
  // email, or a number made with a password before PINs, with its password.
  // A reset link that failed opens straight on the email form, to ask for a new one.
  const [view, setView] = useState<"choose" | "phone" | "pin" | "newpin" | "form">(resetExpired ? "form" : "choose");
  const [pin, setPin] = useState("");
  const [pinAgain, setPinAgain] = useState("");
  const [pinStep, setPinStep] = useState<"set" | "again">("set");
  const [pinShake, setPinShake] = useState(false);
  // The PIN's one field (PinField), kept on the first screen, the number's and the PIN's alike.
  const pinRef = useRef<HTMLInputElement>(null);
  const [pinFocused, setPinFocused] = useState(false);
  // The field itself is out of sight at the top, so the browser doesn't bring the boxes up over the
  // keyboard as it would for a field of its own: while it is focused, the boxes are scrolled into the
  // room the keyboard leaves (the page shrinks for it, interactive-widget=resizes-content), now and
  // whenever that room changes.
  useEffect(() => {
    if (!pinFocused || (view !== "pin" && view !== "newpin")) return;
    const show = () => document.getElementById("login-pin-boxes")?.scrollIntoView({ block: "center", behavior: "smooth" });
    const soon = setTimeout(show, 60);
    const vv = window.visualViewport;
    window.addEventListener("resize", show);
    vv?.addEventListener("resize", show);
    return () => {
      clearTimeout(soon);
      window.removeEventListener("resize", show);
      vv?.removeEventListener("resize", show);
    };
  }, [pinFocused, view, pinStep]);
  // Too many wrong PINs: the boxes stay shut ("Forgot PIN?" still works).
  const [pinLocked, setPinLocked] = useState(false);
  // The PIN step opened on the number this phone last logged in with (lib/pin-phone): back goes to
  // the first screen, and "Another number" asks for one.
  const [knownPhone, setKnownPhone] = useState(false);
  // Google or the fingerprint didn't open the account: the first screen's ring shakes once.
  const [ringShake, setRingShake] = useState(false);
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
  // Whether this phone can use passkeys (the server can't know, so false there). The fingerprint
  // button is always shown, so the buttons never move; where passkeys don't work, it says so.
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
    // It stays at least as long as the chips take to become the ring (less with reduced motion).
    const least = matchMedia("(prefers-reduced-motion: reduce)").matches ? 600 : WELCOME_MS;
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    void Promise.all([Promise.race([handHome(session.user.id), wait(HOME_WAIT_MS)]), wait(least)]).then(() => router.replace("/"));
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
    // A new account on a mobile number is opened with a PIN (the number step), not a password.
    if (mode === "signup" && method === "phone") {
      setView("phone");
      return;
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
    const started = clock();
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    /**
     * It didn't work: back to the form, with a buzz and the password field shaking. A refusal back
     * very fast still lets the wallet be seen for a moment, rather than flash. (Success waits for
     * nothing: the welcome shows while Home loads.)
     */
    const fail = async (msg: string) => {
      const left = 400 - (clock() - started);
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

  /**
   * A PIN goes to the server (each try is counted there), while the wallet waits on the screen as
   * for a password. The session it opens comes back and is set here; anything else goes back to
   * the boxes with what went wrong.
   */
  async function withPinWait(work: () => Promise<PinResult>, failed: (msg: string, locked?: boolean) => void) {
    // The screen to its top, so the wait covers it all. The keyboard stays up (the boxes are only
    // read-only meanwhile), so a wrong PIN can be typed again at once; it goes down once in.
    document.querySelector("main.login-screen")?.scrollTo({ top: 0 });
    setLoading(true);
    setFormError("");
    setResetSent(false);
    setSlow(false);
    setStage("wait");
    const started = clock();
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    let res: PinResult;
    try {
      res = await work();
    } catch {
      res = { ok: false, message: t("হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "That didn't work. Check the internet and try again.") };
    }
    let session: Session | null = null;
    if (res.ok && res.tokens) {
      try {
        session = (await createClient().auth.setSession(res.tokens)).data.session;
      } catch {
        session = null;
      }
      if (!session) res = { ok: false, message: t("হয়নি। আবার চেষ্টা করুন।", "That didn't work. Please try again.") };
    }
    clearTimeout(slowTimer);
    if (session) {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      // The next login on this phone asks only for the PIN.
      if (normalizedPhone) rememberPinPhone(normalizedPhone);
      return finishLogin(session);
    }
    const left = 400 - (clock() - started);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
    setStage(null);
    setLoading(false);
    haptic("error");
    failed(res.message, res.locked);
  }

  /** The number typed: on to its PIN, to a new PIN for a new account, or to its old password. */
  async function submitNumber(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!normalizedPhone) {
      setFormError(t("সঠিক মোবাইল নম্বর দিন (যেমন 1712345678)।", "Enter a valid mobile number (e.g. 1712345678)."));
      return;
    }
    // While the finger is still on the arrow: the focus to the PIN's field, which stays through the
    // wait and the move to the PIN, so the keyboard stays up (it only changes to the number pad).
    setPin("");
    pinRef.current?.focus({ preventScroll: true });
    // After the field is enabled again (it is disabled while the number is checked).
    const back = () => setTimeout(() => document.getElementById("login-phone")?.focus(), 0);
    setLoading(true);
    const res = await phoneKind(normalizedPhone).catch(() => null);
    setLoading(false);
    if (!res) {
      back();
      return setFormError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
    }
    if (!res.ok) {
      back();
      return setFormError(res.message);
    }
    setPin("");
    setPinAgain("");
    setPinLocked(false);
    setResetSent(false);
    if (res.kind === "pin") setView("pin");
    else if (res.kind === "password") openForm("login");
    else {
      setPinStep("set");
      setView("newpin");
    }
  }

  function submitPin(v: string) {
    if (!normalizedPhone) return;
    void withPinWait(
      () => pinLogin(normalizedPhone, v),
      (msg, locked) => {
        setPin("");
        setFormError(msg);
        setPinShake(true);
        if (locked) setPinLocked(true);
      },
    );
  }

  /** A new account: the PIN chosen, then typed again; both must match. */
  function submitNewPin(v: string) {
    setFormError("");
    if (pinStep === "set") {
      if (!fullName.trim()) {
        setPin("");
        setPinShake(true);
        setFormError(t("আগে আপনার নাম দিন।", "Enter your name first."));
        return;
      }
      if (easyPin(v)) {
        setPin("");
        setPinShake(true);
        setFormError(t("এই PIN সহজে আন্দাজ করা যায় (যেমন ১২৩৪৫৬)। অন্য একটা দিন।", "That PIN is easy to guess (like 123456). Choose another."));
        return;
      }
      setPinStep("again");
      return;
    }
    if (v !== pin) {
      setPin("");
      setPinAgain("");
      setPinStep("set");
      setPinShake(true);
      haptic("error");
      setFormError(t("দুটো PIN মেলেনি। আবার দিন।", "The PINs didn't match. Try again."));
      return;
    }
    if (!normalizedPhone) return;
    void withPinWait(
      () => pinSignup(normalizedPhone, v, fullName),
      (msg) => {
        setPin("");
        setPinAgain("");
        setPinStep("set");
        setFormError(msg);
        setPinShake(true);
      },
    );
  }

  /**
   * Mobile number first: the number decides whether it is a login or a new account. A number this
   * phone last logged in with goes straight to its PIN (not for "New here?", which wants a new one).
   */
  function openPhone(useKnown: boolean) {
    setMethod("phone");
    setFormError("");
    setPasskeyMsg("");
    setResetSent(false);
    const known = useKnown ? rememberedPinPhone() : null;
    if (known) {
      setPhone(known.slice(3));
      setPin("");
      setPinLocked(false);
      setKnownPhone(true);
      setView("pin");
      // In the tap itself, so the keyboard comes up with the PIN.
      pinRef.current?.focus({ preventScroll: true });
      return;
    }
    setKnownPhone(false);
    if (!useKnown) setPhone("");
    setView("phone");
  }

  /** "Another number": the kept one is forgotten and a number is asked for. */
  function otherNumber() {
    forgetPinPhone();
    setKnownPhone(false);
    setPhone("");
    setPin("");
    setFormError("");
    setResetSent(false);
    setView("phone");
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
      setRingShake(true);
      haptic("error");
      return;
    }
    finishLogin(data.session);
  }

  /** A passkey added on the account page: the phone's fingerprint or face unlock, no password. */
  async function signInWithPasskey() {
    if (!canPasskey) {
      setRingShake(true);
      haptic("error");
      setPasskeyMsg(
        t(
          "এই ফোন বা ব্রাউজারে আঙুলের ছাপ দিয়ে লগইন চলে না। Google বা মোবাইল নম্বর দিয়ে ঢুকুন।",
          "Fingerprint login doesn't work on this phone or browser. Use Google or your mobile number.",
        ),
      );
      return;
    }
    setLoading(true);
    setFailed(false);
    setPasskeyMsg("");
    setSlow(false);
    setStage("wait");
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPasskey().catch(() => ({ data: null, error: null }));
    if (error || !data?.session) {
      setStage(null);
      setRingShake(true);
      haptic("error");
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
                    A link to set a new PIN or password was sent to <b className="font-num break-all">{res.sentTo}</b>. Open the email and tap the link. Check Spam if you don&apos;t see it.
                  </>
                ) : (
                  <>
                    <b className="font-num break-all">{res.sentTo}</b>-এ নতুন PIN বা পাসওয়ার্ড ঠিক করার লিংক পাঠানো হয়েছে। ইমেইলটি খুলে লিংকে চাপুন। না পেলে Spam দেখুন।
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

  /**
   * One step back: the PIN typed again goes back to choosing it, a PIN to its number (or to the
   * first screen when the number was this phone's own), the number and email steps to the first
   * screen. The on-screen back buttons and the phone's own back do the same.
   */
  function stepBack() {
    if (view === "newpin" && pinStep === "again") {
      setPinStep("set");
      setPin("");
      setPinAgain("");
    } else if ((view === "pin" || view === "newpin") && !knownPhone) setView("phone");
    else setView("choose");
    setFormError("");
    setResetSent(false);
  }
  // Android's back moves between the steps rather than leaving the login (not while a try is checked).
  useBackClose(stepBack, view !== "choose" && !stage);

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

  // The PIN's field, the first thing on the first, the number's and the PIN's screens: React keeps it
  // (the same key in the same place) as the screen changes, focused, keyboard and all.
  const pinStepNow = view === "newpin" && pinStep === "again";
  const pinNeedsName = view === "newpin" && pinStep === "set" && !fullName.trim();
  const pinField = (
    <PinField
      key="pin-field"
      ref={pinRef}
      id="login-pin"
      label={view === "newpin" ? t("নতুন PIN", "New PIN") : t("PIN", "PIN")}
      value={pinStepNow ? pinAgain : pin}
      onChange={pinStepNow ? setPinAgain : setPin}
      onDone={(v) => {
        if (view === "newpin") submitNewPin(v);
        else if (view === "pin") submitPin(v);
      }}
      busy={loading || pinNeedsName || (view === "pin" && pinLocked) || (view !== "pin" && view !== "newpin")}
      onFocusChange={setPinFocused}
      autoComplete={view === "newpin" ? "new-password" : "current-password"}
    />
  );

  if (view === "choose") {
    return (
      <div className="flex w-full max-w-sm flex-1 animate-fade flex-col items-center text-center">
        {pinField}
        {/* Logging in with Google or the fingerprint shows here, in the picture itself: the ring
            turns while the account is checked, and when it opens the chips gather round it. */}
        {/* Centred in the room the buttons leave, so a tall phone has no hole in the middle. */}
        <div className="my-auto flex flex-col items-center pt-[2cqh]">
          <LoginHero state={stage ?? "idle"} shake={ringShake} onShaken={() => setRingShake(false)} />
          {stage ? (
            <div role="status" aria-live="polite" className="login-hello mt-[4cqh] min-h-[6.5rem]">
              <WaitWords stage={stage} slow={slow} name={welcomeName} />
            </div>
          ) : (
            <div className="login-hello mt-[4cqh] min-h-[6.5rem]">
              <h1 className="login-title text-[30px] leading-tight font-bold">{t("My Wallet-এ স্বাগতম", "Welcome to My Wallet")}</h1>
            </div>
          )}
        </div>

        <div inert={!!stage} className={`login-ways flex w-full flex-col gap-4 pt-6 transition-opacity ${stage ? "opacity-40" : ""}`}>
          {loginError}
          {passkeyMsg && (
            <p role="alert" className="text-center text-sm text-[#c2432b]">
              {passkeyMsg}
            </p>
          )}
          <div className="flex justify-between px-1.5">
            <RoundWay label="Google">
              <div className="soft-up rounded-full">
                <GoogleSheetButton
                  lang={lang}
                  attempt={sheetTry}
                  round={ROUND}
                  onToken={(token, nonce) => void signInWithGoogleToken(token, nonce)}
                  fallback={
                    // Drawn as Google's own round button is (a 40 px disc with its G), so the swap to
                    // Google's, once its frame has loaded, isn't seen.
                    <button
                      type="button"
                      onClick={signInWithGoogle}
                      disabled={loading}
                      aria-label={t("Google দিয়ে চালিয়ে যান", "Continue with Google")}
                      className="flex items-center justify-center rounded-full disabled:opacity-60"
                      style={{ width: ROUND, height: ROUND }}
                    >
                      <span className="g-disc flex h-10 w-10 items-center justify-center rounded-full">
                        <GoogleLogo size={18} />
                      </span>
                    </button>
                  }
                />
              </div>
            </RoundWay>
            <RoundWay label={t("মোবাইল", "Mobile")}>
              <button
                type="button"
                onClick={() => openPhone(true)}
                disabled={loading}
                aria-label={t("মোবাইল নম্বর দিয়ে", "Use mobile number")}
                className="soft-up flex items-center justify-center rounded-full disabled:opacity-60"
                style={{ width: ROUND, height: ROUND }}
              >
                <Smartphone className="h-7 w-7 text-brand" aria-hidden="true" />
              </button>
            </RoundWay>
            <RoundWay label={t("আঙুল", "Fingerprint")}>
              <button
                type="button"
                onClick={signInWithPasskey}
                disabled={loading}
                aria-label={t("আঙুলের ছাপ / পাসকি দিয়ে", "Use fingerprint / passkey")}
                className="soft-up flex items-center justify-center rounded-full disabled:opacity-60"
                style={{ width: ROUND, height: ROUND }}
              >
                <Fingerprint className="h-8 w-8 text-brand" aria-hidden="true" />
              </button>
            </RoundWay>
          </div>
          <div className="login-links mt-2 flex flex-col items-center">
            <button type="button" onClick={() => openPhone(false)} disabled={loading} className="min-h-11 text-[15px] font-semibold text-brand disabled:opacity-60">
              {t("নতুন? অ্যাকাউন্ট খুলুন", "New here? Create an account")}
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod("email");
                setPhone("");
                openForm("login");
              }}
              disabled={loading}
              className="min-h-11 text-sm font-semibold text-muted disabled:opacity-60"
            >
              {t("ইমেইল দিয়ে ঢুকুন", "Use email instead")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const errorLine = formError && (
    <p role="alert" className="text-center text-sm text-[#c2432b]">
      {formError}
    </p>
  );
  const resetLine = resetSent && (
    <p
      role="status"
      className={`rounded-2xl px-4 py-3 text-sm ${resetNote?.info ? "bg-[#fff4dc] text-[#7a4f00]" : "bg-[#e3f1ea] text-[#0b6b4a]"}`}
    >
      {resetNote?.body}
    </p>
  );
  const shownPhone = normalizedPhone ? `+880 ${normalizedPhone.slice(3, 7)}-${normalizedPhone.slice(7)}` : "";

  if (view === "phone") {
    return (
      <div className="flex w-full max-w-sm flex-1 animate-fade flex-col">
        {pinField}
        <BackButton
          label={t("পেছনে যান", "Go back")}
          onClick={() => {
            setView("choose");
            setFormError("");
          }}
        />
        <h1 className="mt-7 text-[26px] leading-tight font-bold">{t("মোবাইল নম্বর দিন", "Your mobile number")}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          {t("অ্যাকাউন্ট থাকলে PIN চাইবে, না থাকলে নতুন অ্যাকাউন্ট খুলবে।", "An existing account asks for its PIN; a new number opens an account.")}
        </p>
        <form onSubmit={submitNumber} className="mt-8 flex flex-col gap-2.5" noValidate autoComplete="off">
          <label htmlFor="login-phone" className="pl-5 text-sm font-semibold text-muted">
            {t("মোবাইল নম্বর", "Mobile number")}
          </label>
          <div className="soft-in flex h-16 items-center gap-2 rounded-full pr-2 pl-5">
            <span className="font-num flex items-center gap-1.5 text-[17px] font-bold text-muted">
              <BangladeshFlag />
              +880
            </span>
            <input
              id="login-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="1712345678"
              maxLength={14}
              autoFocus
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="font-num min-w-0 flex-1 bg-transparent text-[18px] font-semibold outline-none focus-visible:outline-none"
            />
            {/* While the number is looked up, a ring turns round the arrow (it stays green, not greyed). */}
            <button
              type="submit"
              disabled={loading}
              // Pressing it leaves the focus in the number field, so the keyboard stays up until the
              // PIN's boxes take the focus over (a button taking it put the keyboard down).
              onMouseDown={(e) => e.preventDefault()}
              aria-label={loading ? t("নম্বর দেখা হচ্ছে…", "Checking the number…") : t("এগিয়ে যান", "Continue")}
              aria-busy={loading || undefined}
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white shadow-[0_6px_14px_rgba(15,157,104,0.35)] transition-transform active:scale-92"
            >
              {loading && (
                <svg viewBox="0 0 60 60" className="go-ring pointer-events-none absolute -inset-1.5" aria-hidden="true">
                  <circle cx="30" cy="30" r="28" fill="none" strokeWidth="3" className="go-ring-track" />
                  <circle cx="30" cy="30" r="28" fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray="44 176" className="go-ring-arc" />
                </svg>
              )}
              <ArrowRight className={`h-5.5 w-5.5 transition ${loading ? "scale-75 opacity-70" : ""}`} aria-hidden="true" />
            </button>
          </div>
          {formError && (
            <p role="alert" className="pl-5 text-sm text-[#c2432b]">
              {formError}
            </p>
          )}
        </form>
        <div className="mt-auto flex flex-col gap-4 pt-10">
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="soft-in-sm h-1 flex-1 rounded-full" />
            {t("অথবা", "or")}
            <span className="soft-in-sm h-1 flex-1 rounded-full" />
          </div>
          <button
            type="button"
            onClick={() => {
              setMethod("email");
              setPhone("");
              openForm("login");
            }}
            className="soft-up login-btn flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full px-5 text-[16px] font-semibold"
          >
            <Mail className="h-5 w-5 text-brand" aria-hidden="true" />
            {t("ইমেইল দিয়ে", "Use email")}
          </button>
        </div>
      </div>
    );
  }

  if (view === "pin" || view === "newpin") {
    const isNew = view === "newpin";
    const again = isNew && pinStep === "again";
    // A new account is two steps (a name and a PIN, then the PIN again); its PIN waits for the name.
    const needName = isNew && !again && !fullName.trim();
    const changeNumber = () => {
      setKnownPhone(false);
      setPin("");
      setPinAgain("");
      setPinStep("set");
      setFormError("");
      setResetSent(false);
      setView("phone");
    };
    return (
      <div className="flex w-full max-w-sm flex-1 animate-fade flex-col">
        {pinField}
        {stage && <LoginWait stage={stage} slow={slow} name={welcomeName} />}
        <div className="flex items-center justify-between">
          <BackButton label={t("পেছনে যান", "Go back")} onClick={stepBack} />
          {isNew && (
            <span className="font-num text-[13px] font-semibold text-muted">
              {again ? t("ধাপ ২ / ২", "Step 2 of 2") : t("ধাপ ১ / ২", "Step 1 of 2")}
            </span>
          )}
        </div>
        {isNew && (
          <div className="mt-5 flex gap-2" aria-hidden="true">
            <span className="h-1.5 flex-1 rounded-full bg-brand" />
            <span className={`h-1.5 flex-1 rounded-full transition-colors ${again ? "bg-brand" : "soft-in-sm"}`} />
          </div>
        )}

        {/* The icon beside the title, not over it: less height, so the PIN stays clear of the keyboard. */}
        <div className={isNew ? "mt-5" : "mt-6"}>
          <div className="flex items-center gap-3">
            <div className="soft-up flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              {isNew && !again ? (
                <UserRound className="h-5.5 w-5.5 text-brand" aria-hidden="true" />
              ) : (
                <LockKeyhole className="h-5.5 w-5.5 text-brand" aria-hidden="true" />
              )}
            </div>
            <h1 className="text-[24px] leading-tight font-bold">
              {!isNew ? t("PIN দিন", "Enter your PIN") : again ? t("PIN আবার দিন", "Confirm your PIN") : t("নতুন অ্যাকাউন্ট খুলুন", "Create your account")}
            </h1>
          </div>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">
            {!isNew
              ? t("এই নম্বরের অ্যাকাউন্টে ঢুকতে ৬ সংখ্যার PIN দিন", "Enter the 6-digit PIN for this number")
              : again
                ? t("মিলিয়ে দেখতে একই PIN আরেকবার দিন", "Type the same PIN once more to make sure")
                : t("আপনার নাম আর লগইনের জন্য একটা PIN ঠিক করুন", "Add your name and choose a PIN to log in with")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="soft-in-sm font-num inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[14px] font-semibold">
              <BangladeshFlag />
              {shownPhone}
            </span>
            {(isNew ? !again : knownPhone) && (
              <button
                type="button"
                onClick={isNew ? changeNumber : otherNumber}
                disabled={loading}
                className="min-h-11 px-1 text-sm font-semibold text-brand disabled:opacity-60"
              >
                {isNew ? t("বদলান", "Change") : t("অন্য নম্বর", "Another number")}
              </button>
            )}
          </div>
        </div>

        {/* A form only so the keyboard's Enter on the name goes on to the PIN (nothing is sent by it). */}
        <form
          className="contents"
          autoComplete="off"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            document.getElementById("login-pin")?.focus();
          }}
        >
        <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
        {isNew && !again && (
          <div className="mt-7 flex flex-col gap-2">
            <label htmlFor="pin-name" className="pl-1 text-sm font-semibold text-muted">
              {t("আপনার নাম", "Your name")}
            </label>
            <div className="soft-in flex h-14 items-center gap-3 rounded-2xl px-4">
              <UserRound className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
              <LineInput
                id="pin-name"
                autoComplete="name"
                autoCapitalize="words"
                autoFocus
                value={fullName}
                maxLength={60}
                placeholder={t("যেমন: রহিম উদ্দিন", "e.g. Rahim Uddin")}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setFormError("");
                }}
                className="min-w-0 flex-1 bg-transparent text-base outline-none focus-visible:outline-none"
              />
            </div>
          </div>
        )}

        <div className="mt-7 flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <span className="text-sm font-semibold text-muted">
              {again ? t("একই PIN আবার", "The same PIN again") : isNew ? t("৬ সংখ্যার PIN", "6-digit PIN") : t("PIN", "PIN")}
            </span>
            {isNew && !again && (
              <span className="text-xs text-muted">{t("১২৩৪৫৬ বা ১১১১১১ চলবে না", "Not 123456 or 111111")}</span>
            )}
          </div>
          <div className={`transition-opacity ${needName ? "opacity-45" : ""}`}>
            {/* The boxes of the screen's one PIN field (pinField, above): pressing them focuses it,
                or the name first while there is none. */}
            <PinBoxes
              id="login-pin-boxes"
              label={isNew ? t("নতুন PIN", "New PIN") : t("PIN", "PIN")}
              value={again ? pinAgain : pin}
              onChange={again ? setPinAgain : setPin}
              onDone={isNew ? submitNewPin : submitPin}
              shaking={pinShake}
              onShaken={() => setPinShake(false)}
              field={{
                focused: pinFocused,
                onPress: () => (needName ? document.getElementById("pin-name") : pinRef.current)?.focus({ preventScroll: true }),
              }}
            />
          </div>
          {needName && <p className="px-1 text-xs text-muted">{t("আগে নাম লিখুন, তারপর PIN", "Add your name first, then the PIN")}</p>}
        </div>
        </form>
        <div className="mt-4 flex flex-col gap-3">
          {errorLine}
          {resetLine}
        </div>
        {!isNew && (
          <button
            type="button"
            onClick={forgotPassword}
            disabled={loading}
            className="mt-3 min-h-11 self-center text-sm font-semibold text-brand disabled:opacity-60"
          >
            {t("PIN ভুলে গেছেন?", "Forgot PIN?")}
          </button>
        )}

        <div className="login-note mt-auto pt-8">
          <div className="soft-up flex items-start gap-3 rounded-2xl p-4 text-left">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            <p className="text-[13px] leading-relaxed text-muted">
              {isNew
                ? t(
                    "এই PIN দিয়ে যেকোনো ফোন থেকে লগইন করবেন। এটা অ্যাপ লকের PIN থেকে আলাদা; কাউকে বলবেন না।",
                    "You'll use this PIN to log in from any phone. It's separate from the app lock's PIN; keep it to yourself.",
                  )
                : t("৫ বার ভুল PIN দিলে নম্বরটা কিছুক্ষণের জন্য আটকে যাবে।", "After 5 wrong tries the number is locked for a while.")}
            </p>
          </div>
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

      <div className="login-tabs mt-4 flex gap-7 border-b border-[#e3e8e5]">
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

      <form onSubmit={submitPhone} className="login-form mt-7 flex flex-col gap-5.5" noValidate>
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

      <div className="login-alt mt-auto flex flex-col items-center gap-4 pt-10">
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
    // Login has a soft grey of its own, light and dark (--soft in globals.css; BARS.login, so the status bar matches). "login-screen" lets what is inside measure the room it has (the phone's
    // screen, or the frame on a wide one).
    <div className="fixed inset-0 flex items-center justify-center sm:static sm:min-h-dvh sm:px-4 sm:py-5">
      <main className="no-scrollbar relative flex h-full w-full flex-col items-center overflow-y-auto login-screen overscroll-y-contain px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:h-212.5 sm:max-h-[92vh] sm:w-105 sm:rounded-[2.6rem] sm:border-8 sm:border-slate-900 sm:shadow-2xl">
        <SilentUpdate />
        <LoginCardFor />
        <VersionNote />
      </main>
    </div>
  );
}
