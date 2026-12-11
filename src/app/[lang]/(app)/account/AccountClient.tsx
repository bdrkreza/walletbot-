"use client";

import {
  Bell,
  BellRing,
  CalendarClock,
  FileSpreadsheet,
  FileText,
  DatabaseBackup,
  Fingerprint,
  HandCoins,
  KeyRound,
  LockKeyhole,
  MailCheck,
  Landmark,
  Trash2,
  Search,
  Check,
  ChevronRight,
  Download,
  Upload,
  Languages,
  Lock,
  LogOut,
  MessageSquareX,
  Moon,
  Mic,
  Pencil,
  PiggyBank,
  LayoutGrid,
  Share,
  SquarePlus,
  Sun,
  SunMoon,
  Target,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { promptInstall, useInstall } from "@/lib/install";
import { forgetSessionUser } from "@/lib/offline-queue";
import { bioAvailable, checkPin, disableBio, enableBio, isValidPin, lockState, removeLock, setPin, subscribeLock } from "@/lib/app-lock";
import { askNotifyPermission, notifySupported } from "@/lib/notify";
import { passkeyError, passkeySupported } from "@/lib/passkey";
import { disablePush, enablePush, pushEnabled, pushSupported } from "@/lib/push";
import { createClient } from "@/lib/supabase/client";
import { bn, dayLabel } from "@/lib/format";
import { getTheme, setTheme, subscribeTheme, type Theme } from "@/lib/theme";
import { clearChatHistory } from "../chat-actions";
import { setLanguage, updateName } from "./actions";
import { removeRecoveryEmail, sendRecoveryCode, verifyRecoveryCode } from "./recovery-actions";
import type { Lang } from "@/lib/i18n";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

function Row({
  icon: Icon,
  tile,
  title,
  sub,
  href,
  file = false,
  onClick,
  danger = false,
}: {
  icon: LucideIcon;
  tile: string;
  title: string;
  sub?: string;
  href?: string;
  /** The link is a download rather than a page in the app. */
  file?: boolean;
  onClick?: () => void;
  danger?: boolean;
}) {
  const body: ReactNode = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tile}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-bold ${danger ? "text-rose-600" : "text-slate-900"}`}>{title}</span>
        {sub && <span className="font-num block truncate text-[11px] text-slate-500">{sub}</span>}
      </span>
      {!danger && <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />}
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50";
  if (href && file) {
    return (
      <a href={href} download className={cls}>
        {body}
      </a>
    );
  }
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

export default function AccountClient({
  recovery,
  name,
  contact,
  method,
  budgetText,
  salaryText,
}: {
  /** A phone account's recovery email (null: none yet); null for other accounts. */
  recovery: { email: string | null } | null;
  name: string;
  contact: string;
  method: string;
  budgetText: string;
  salaryText: string;
}) {
  const { confirm, toast } = useAppUI();
  const t = useT();
  const [editingName, setEditingName] = useState(false);
  const initials = name ? [...name].slice(0, 2).join("") : null;

  function askClearChat() {
    confirm({
      title: t("AI চ্যাট মুছে ফেলবেন?", "Clear the AI chat?"),
      message: t("চ্যাটের সব মেসেজ মুছে যাবে। সেভ করা হিসাব মুছবে না।", "Every chat message will be deleted. Saved entries stay."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, clear it"),
      onConfirm: async () => {
        const { ok } = await clearChatHistory().catch(() => ({ ok: false }));
        toast(ok ? t("AI চ্যাট মুছে ফেলা হয়েছে", "AI chat cleared") : t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't clear it. Please try again."));
      },
    });
  }

  return (
    <div className="space-y-4 px-4 pb-6 pt-4">
      <h2 className="text-lg font-bold text-slate-900">{t("অ্যাকাউন্ট", "Account")}</h2>

      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-5 text-white shadow-lg shadow-emerald-700/20">
        <div className="hero-pattern pointer-events-none absolute inset-0" />
        <div className="relative flex items-center gap-3.5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-xl font-bold ring-2 ring-white/30">
            {initials ?? <UserRound className="h-7 w-7" />}
          </span>
          <div className="min-w-0 flex-1">
            {name ? (
              <p className="truncate text-lg font-bold">{name}</p>
            ) : (
              <p className="text-sm font-semibold text-emerald-100">{t("এখনো নাম দেওয়া হয়নি", "No name yet")}</p>
            )}
            {contact && <p className="font-num truncate text-xs text-emerald-100">{contact}</p>}
            <span className="mt-1 inline-block rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">{method}</span>
          </div>
          <button
            type="button"
            onClick={() => setEditingName(true)}
            aria-label={name ? t("নাম বদলান", "Change name") : t("নাম যোগ করুন", "Add your name")}
            className={`shrink-0 rounded-xl text-xs font-bold transition ${
              name ? "bg-white/15 p-2 hover:bg-white/25" : "bg-white px-3 py-2 text-emerald-800 hover:bg-emerald-50"
            }`}
          >
            {name ? <Pencil className="h-4 w-4" /> : t("নাম দিন", "Add name")}
          </button>
        </div>
      </section>

      <div>
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("হিসাবের সেটিং", "Account settings")}</h3>
        <div className={`${CARD} divide-y divide-slate-100`}>
          <Row icon={Target} tile="bg-emerald-50 text-emerald-700" title={t("মাসের মোট বাজেট", "Monthly budget")} sub={budgetText} href="/budget" />
          <Row icon={Wallet} tile="bg-teal-50 text-teal-600" title={t("মাসিক বেতন (নিজে থেকে যোগ)", "Monthly salary (added automatically)")} sub={salaryText} href="/budget" />
          <Row icon={LayoutGrid} tile="bg-violet-50 text-violet-600" title={t("খাতসমূহ", "Categories")} sub={t("খাত আর ধরন সাজান", "Manage categories and types")} href="/categories" />
          <Row icon={Users} tile="bg-amber-50 text-amber-700" title={t("বাকি ও পাওনা", "Dues")} sub={t("ধার দেওয়া-নেওয়ার তালিকা", "Money you lent and borrowed")} href="/dues" />
          <Row icon={PiggyBank} tile="bg-pink-50 text-pink-600" title={t("সঞ্চয়ের লক্ষ্য", "Savings goals")} sub={t("লক্ষ্য ঠিক করে টাকা জমান", "Set a goal and save towards it")} href="/goals" />
          <Row icon={CalendarClock} tile="bg-indigo-50 text-indigo-600" title={t("নিয়মিত হিসাব", "Repeating entries")} sub={t("ভাড়া, বিল: প্রতি মাসে নিজে থেকে যোগ", "Rent and bills, added every month")} href="/recurring" />
          <Row icon={Landmark} tile="bg-sky-50 text-sky-700" title={t("কিস্তি (EMI)", "Installments (EMI)")} sub={t("লোন বা কিস্তির কেনাকাটা: কত বাকি", "Loans and EMIs: what's left to pay")} href="/emi" />
          <Row icon={HandCoins} tile="bg-emerald-50 text-emerald-700" title={t("যাকাত হিসাব", "Zakat calculator")} sub={t("সম্পদ থেকে যাকাত কত হবে", "How much zakat you owe")} href="/zakat" />
        </div>
      </div>

      <div>
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("AI সহকারী", "AI assistant")}</h3>
        <div className={`${CARD} divide-y divide-slate-100`}>
          <Row icon={Mic} tile="bg-emerald-600 text-white" title={t("বলে হিসাব রাখুন", "Add by voice")} sub={t("মাইক চেপে খরচ বলুন", "Tap the mic and say what you spent")} href="/voice" />
          <Row icon={MessageSquareX} tile="bg-slate-100 text-slate-600" title={t("AI চ্যাট মুছে ফেলুন", "Clear AI chat")} sub={t("সেভ করা হিসাব থাকবে", "Saved entries stay")} onClick={askClearChat} />
        </div>
      </div>

      <div>
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("ডাউনলোড ও রিপোর্ট", "Downloads & reports")}</h3>
        <div className={`${CARD} divide-y divide-slate-100`}>
          <Row icon={FileText} tile="bg-rose-50 text-rose-600" title={t("মাসিক রিপোর্ট (PDF)", "Monthly report (PDF)")} sub={t("প্রিন্ট করুন বা PDF হিসেবে সেভ করুন", "Print it or save it as a PDF")} href="/report" />
          <Row icon={FileSpreadsheet} tile="bg-emerald-50 text-emerald-700" title={t("এ মাসের হিসাব (CSV)", "This month's entries (CSV)")} sub={t("Excel বা Google Sheets-এ খুলবে", "Opens in Excel or Google Sheets")} href="/api/export" file />
          <Row icon={Search} tile="bg-sky-50 text-sky-600" title={t("খুঁজে ডাউনলোড করুন", "Search and download")} sub={t("সময়, খাত, ওয়ালেট বেছে নিন", "Pick a period, category or wallet")} href="/search" />
        </div>
      </div>

      <BackupRestore />

      <InstallApp />

      <SecuritySettings recovery={recovery} />

      <ThemePicker />

      <LanguagePicker />

      <form
        action="/auth/signout"
        method="post"
        onSubmit={() => {
          removeLock();
          forgetSessionUser();
        }}
        className={CARD}
      >
        <button className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-rose-50">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <LogOut className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold text-rose-600">{t("লগআউট", "Log out")}</span>
        </button>
      </form>

      <p className="pt-1 text-center text-[11px] text-slate-400">My Wallet · {t("কথা বলেই হিসাব রাখুন", "Keep your accounts just by talking")}</p>

      {editingName && (
        <NameSheet
          name={name}
          onClose={() => setEditingName(false)}
          onSaved={(m) => {
            setEditingName(false);
            toast(m);
          }}
        />
      )}
    </div>
  );
}

/**
 * Install the app, for whoever said "Later" to the banner. Shown only while the app runs in a
 * browser that can install it: one tap on Chrome and Edge, the Share-menu steps on iPhone Safari.
 */
function InstallApp() {
  const t = useT();
  const { toast } = useAppUI();
  const { installed, canPrompt, ios } = useInstall();
  const [steps, setSteps] = useState(false);

  if (installed || (!canPrompt && !ios)) return null;

  const install = async () => {
    if (!canPrompt) return setSteps(true);
    const outcome = await promptInstall();
    if (outcome === "accepted") toast(t("অ্যাপ ইনস্টল হচ্ছে", "Installing the app"));
  };

  return (
    <>
      <div className={CARD}>
        <Row
          icon={Download}
          tile="bg-emerald-600 text-white"
          title={t("অ্যাপ ইনস্টল করুন", "Install the app")}
          sub={t("হোম স্ক্রিন থেকে এক চাপেই খুলবে", "Open it from your home screen in one tap")}
          onClick={install}
        />
      </div>
      {steps && (
        <Sheet title={t("হোম স্ক্রিনে যোগ করুন", "Add to Home Screen")} onClose={() => setSteps(false)} tall={false}>
          <ol className="space-y-3 p-5 text-sm text-slate-700">
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Share className="h-4 w-4" />
              </span>
              {t("Safari-র নিচের Share বোতাম চাপুন", "Tap the Share button at the bottom of Safari")}
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <SquarePlus className="h-4 w-4" />
              </span>
              {t("তালিকা থেকে “Add to Home Screen” বেছে নিন", "Choose “Add to Home Screen” from the list")}
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Check className="h-4 w-4" />
              </span>
              {t("উপরে ডানে “Add” চাপুন", "Tap “Add” at the top right")}
            </li>
          </ol>
        </Sheet>
      )}
    </>
  );
}

/** App lock (PIN, fingerprint) and reminder notifications: both kept on this phone only. */
function SecuritySettings({ recovery }: { recovery: { email: string | null } | null }) {
  const t = useT();
  const { toast } = useAppUI();
  const lock = useSyncExternalStore(subscribeLock, lockState, () => "none" as const);
  const [lockOpen, setLockOpen] = useState(false);
  const [passkeysOpen, setPasskeysOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const router = useRouter();
  const canPasskey = useSyncExternalStore(
    () => () => {},
    passkeySupported,
    () => false,
  );
  const notify = useSyncExternalStore(
    () => () => {},
    () => (notifySupported() ? Notification.permission : "unsupported"),
    () => "default" as const,
  );
  const [notifyNow, setNotifyNow] = useState<string | null>(null);
  const permission = notifyNow ?? notify;
  const lang = useLang();
  const canPush = useSyncExternalStore(
    () => () => {},
    pushSupported,
    () => false,
  );
  const [pushOn, setPushOn] = useState<boolean | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (!canPush) return;
    let live = true;
    void pushEnabled().then((on) => live && setPushOn(on));
    return () => {
      live = false;
    };
  }, [canPush]);

  async function togglePush() {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (pushOn) {
        await disablePush();
        setPushOn(false);
        toast(t("রাতের রিমাইন্ডার বন্ধ হয়েছে", "Nightly reminder is off"));
      } else {
        const res = await enablePush(lang);
        setPushOn(res === "on");
        if (res === "on") setNotifyNow("granted");
        toast(
          res === "on"
            ? t("প্রতি রাত ১০টায় মনে করিয়ে দেবে, যদি সেদিন কিছু না লেখেন", "You'll get a nudge at 10 pm on days you haven't added anything")
            : res === "denied"
              ? t("ব্রাউজারের সেটিং থেকে নোটিফিকেশন চালু করুন", "Allow notifications in your browser settings")
              : t("চালু করা গেল না, পরে আবার চেষ্টা করুন", "Couldn't turn it on, try again later"),
        );
      }
    } catch {
      toast(t("নেট সংযোগ নেই, পরে আবার চেষ্টা করুন", "No connection, try again later"));
    } finally {
      // Never left spinning after a failure.
      setPushBusy(false);
    }
  }

  async function turnOnNotify() {
    const res = await askNotifyPermission();
    setNotifyNow(res);
    toast(
      res === "granted"
        ? t("রিমাইন্ডার চালু হয়েছে", "Reminders turned on")
        : res === "denied"
          ? t("ব্রাউজারের সেটিং থেকে নোটিফিকেশন চালু করুন", "Allow notifications in your browser settings")
          : t("এই ব্রাউজারে নোটিফিকেশন নেই", "This browser can't show notifications"),
    );
  }

  return (
    <div>
      <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("নিরাপত্তা ও রিমাইন্ডার", "Security & reminders")}</h3>
      <div className={`${CARD} divide-y divide-slate-100`}>
        <Row
          icon={Lock}
          tile="bg-slate-100 text-slate-700"
          title={t("অ্যাপ লক (PIN / আঙুলের ছাপ)", "App lock (PIN / fingerprint)")}
          sub={lock === "none" ? t("বন্ধ", "Off") : lock === "bio" ? t("PIN ও আঙুলের ছাপ চালু", "PIN and fingerprint on") : t("PIN চালু", "PIN on")}
          onClick={() => setLockOpen(true)}
        />
        <Row
          icon={LockKeyhole}
          tile="bg-slate-100 text-slate-600"
          title={t("পাসওয়ার্ড বদলান", "Change password")}
          sub={t("নতুন পাসওয়ার্ড দিন", "Set a new password")}
          href="/reset-password"
        />
        {recovery && (
          <Row
            icon={MailCheck}
            tile="bg-sky-50 text-sky-700"
            title={t("রিকভারি ইমেইল", "Recovery email")}
            sub={recovery.email ?? t("নেই: পাসওয়ার্ড ভুলে গেলে কাজে লাগবে", "None: helps if you forget your password")}
            onClick={() => setRecoveryOpen(true)}
          />
        )}
        {canPasskey && (
          <Row
            icon={KeyRound}
            tile="bg-emerald-50 text-emerald-700"
            title={t("পাসকি দিয়ে লগইন", "Log in with a passkey")}
            sub={t("আঙুলের ছাপে লগইন, পাসওয়ার্ড লাগবে না", "Log in with your fingerprint, no password")}
            onClick={() => setPasskeysOpen(true)}
          />
        )}
        <Row
          icon={Bell}
          tile="bg-amber-50 text-amber-700"
          title={t("বাকি/পাওনার রিমাইন্ডার", "Dues reminders")}
          sub={
            permission === "granted"
              ? t("চালু: অ্যাপ খুললে ফেরতের তারিখের নোটিফিকেশন", "On: a notification when you open the app on a pay-back date")
              : permission === "denied"
                ? t("ব্রাউজারে বন্ধ করা আছে", "Blocked in the browser")
                : permission === "unsupported"
                  ? t("এই ব্রাউজারে হয় না", "Not available in this browser")
                  : t("চালু করতে চাপুন", "Tap to turn on")
          }
          onClick={permission === "default" ? turnOnNotify : undefined}
        />
        {canPush && (
          <Row
            icon={BellRing}
            tile="bg-blue-50 text-blue-700"
            title={t("রাতের রিমাইন্ডার", "Nightly reminder")}
            sub={
              pushBusy
                ? t("একটু অপেক্ষা…", "One moment…")
                : pushOn
                  ? t("চালু: রাত ১০টায়, যদি সেদিন কিছু না লেখেন। বন্ধ করতে চাপুন", "On: at 10 pm on days with nothing added. Tap to turn off")
                  : t("বন্ধ: চালু করতে চাপুন", "Off: tap to turn on")
            }
            onClick={pushOn === null ? undefined : togglePush}
          />
        )}
      </div>
      {passkeysOpen && <PasskeySheet onClose={() => setPasskeysOpen(false)} />}
      {recoveryOpen && recovery && (
        <RecoverySheet
          current={recovery.email}
          onClose={() => setRecoveryOpen(false)}
          onDone={(m) => {
            setRecoveryOpen(false);
            toast(m);
            // Show the saved (or removed) email in the row now.
            router.refresh();
          }}
        />
      )}
      {lockOpen && <LockSheet state={lock} onClose={() => setLockOpen(false)} onDone={(m) => { setLockOpen(false); toast(m); }} />}
    </div>
  );
}

function LockSheet({ state, onClose, onDone }: { state: "none" | "pin" | "bio"; onClose: () => void; onDone: (message: string) => void }) {
  const t = useT();
  const [step, setStep] = useState<"menu" | "new" | "confirm" | "off">(state === "none" ? "new" : "menu");
  const [first, setFirst] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [bioOk, setBioOk] = useState(false);

  useEffect(() => {
    let live = true;
    void bioAvailable().then((ok) => live && setBioOk(ok));
    return () => {
      live = false;
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (step === "new") {
      if (!isValidPin(value)) return setError(t("৪ থেকে ৬ সংখ্যার PIN দিন", "Enter a 4 to 6 digit PIN"));
      setFirst(value);
      setValue("");
      return setStep("confirm");
    }
    if (step === "confirm") {
      if (value !== first) {
        setValue("");
        return setError(t("দুটো PIN মেলেনি, আবার দিন", "The PINs don't match, try again"));
      }
      setBusy(true);
      await setPin(value);
      setBusy(false);
      return onDone(t("অ্যাপ লক চালু হয়েছে", "App lock is on"));
    }
    if (step === "off") {
      setBusy(true);
      const ok = await checkPin(value);
      setBusy(false);
      if (!ok) {
        setValue("");
        return setError(t("PIN মেলেনি", "Wrong PIN"));
      }
      removeLock();
      return onDone(t("অ্যাপ লক বন্ধ হয়েছে", "App lock is off"));
    }
  }

  async function toggleBio() {
    setError("");
    if (state === "bio") {
      disableBio();
      return onDone(t("আঙুলের ছাপ বন্ধ হয়েছে", "Fingerprint unlock is off"));
    }
    try {
      if (await enableBio("My Wallet")) onDone(t("আঙুলের ছাপ দিয়ে খোলা চালু হয়েছে", "Fingerprint unlock is on"));
    } catch {
      setError(t("আঙুলের ছাপ চালু করা গেল না", "Couldn't turn on fingerprint unlock"));
    }
  }

  const field =
    "font-num w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-center text-2xl tracking-[0.5em] focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

  return (
    <Sheet title={t("অ্যাপ লক", "App lock")} onClose={onClose} tall={false}>
      {step === "menu" ? (
        <div className="space-y-2 p-5">
          <button type="button" onClick={() => setStep("new")} className="w-full rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-800">
            {t("PIN বদলান", "Change PIN")}
          </button>
          {bioOk && (
            <button type="button" onClick={() => void toggleBio()} className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-800">
              <Fingerprint className="h-4 w-4" />
              {state === "bio" ? t("আঙুলের ছাপ বন্ধ করুন", "Turn off fingerprint") : t("আঙুলের ছাপ দিয়ে খোলা চালু করুন", "Unlock with fingerprint")}
            </button>
          )}
          <button type="button" onClick={() => setStep("off")} className="w-full rounded-xl bg-rose-50 py-3 text-sm font-bold text-rose-600">
            {t("অ্যাপ লক বন্ধ করুন", "Turn off app lock")}
          </button>
          {error && (
            <p role="alert" className="text-center text-xs font-semibold text-rose-600">
              {error}
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3 p-5">
          <label htmlFor="lockPin" className="block text-center text-sm font-bold text-slate-700">
            {step === "new" ? t("নতুন PIN দিন (৪-৬ সংখ্যা)", "Choose a PIN (4-6 digits)") : step === "confirm" ? t("PIN আবার দিন", "Enter the PIN again") : t("বর্তমান PIN দিন", "Enter your current PIN")}
          </label>
          <input
            id="lockPin"
            key={step}
            autoFocus
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
            className={field}
          />
          {step === "new" && (
            <p className="text-center text-[11px] text-slate-500">
              {t("শুধু এই ফোনে থাকবে। ভুলে গেলে লগআউট করে আবার লগইন করলেই হবে।", "Kept on this phone only. If you forget it, log out and sign in again.")}
            </p>
          )}
          {error && (
            <p role="alert" className="text-center text-xs font-semibold text-rose-600">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy || value.length < 4} className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60">
            {busy ? t("একটু অপেক্ষা…", "One moment…") : step === "off" ? t("বন্ধ করুন", "Turn off") : step === "new" ? t("পরের ধাপ", "Next") : t("চালু করুন", "Turn on")}
          </button>
        </form>
      )}
    </Sheet>
  );
}

type PasskeyItem = { id: string; friendly_name?: string; created_at: string; last_used_at?: string };

/** Passkeys for signing in: this account's list, add this phone's, remove one. Stored by Supabase. */
function PasskeySheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const [items, setItems] = useState<PasskeyItem[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void createClient()
      .auth.passkey.list()
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setError(passkeyError(error, t) ?? "");
        setItems(data ?? []);
      });
    return () => {
      live = false;
    };
  }, [t]);

  async function add() {
    setBusy(true);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.registerPasskey();
    if (error) {
      setError(passkeyError(error, t) ?? "");
      setBusy(false);
      return;
    }
    const { data } = await supabase.auth.passkey.list();
    setItems(data ?? []);
    setBusy(false);
    toast(t("পাসকি যোগ হয়েছে। এখন আঙুলের ছাপে লগইন করতে পারবেন।", "Passkey added. You can now log in with your fingerprint."));
  }

  async function remove(id: string) {
    setBusy(true);
    setError("");
    const { error } = await createClient().auth.passkey.delete({ passkeyId: id });
    setBusy(false);
    if (error) return setError(t("মোছা গেল না, আবার চেষ্টা করুন।", "Couldn't remove it, please try again."));
    setItems((all) => (all ?? []).filter((p) => p.id !== id));
    toast(t("পাসকি মুছে ফেলা হয়েছে", "Passkey removed"));
  }

  return (
    <Sheet title={t("পাসকি দিয়ে লগইন", "Log in with a passkey")} onClose={onClose} tall={false}>
      <div className="space-y-3 p-5">
        <p className="text-xs leading-relaxed text-slate-500">
          {t(
            "পাসকি যোগ করলে লগইন পাতায় \"আঙুলের ছাপ / পাসকি দিয়ে\" চেপে ফোনের আঙুলের ছাপ বা ফেস দিয়েই ঢুকতে পারবেন, পাসওয়ার্ড লাগবে না।",
            "With a passkey, tap \"Use fingerprint / passkey\" on the login page and sign in with your phone's fingerprint or face, no password needed.",
          )}
        </p>
        {items === null ? (
          <p className="py-2 text-center text-xs text-slate-400">{t("লোড হচ্ছে…", "Loading…")}</p>
        ) : items.length > 0 ? (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl ring-1 ring-slate-100">
            {items.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3.5 py-2.5">
                <KeyRound className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-800">{p.friendly_name || t("পাসকি", "Passkey")}</p>
                  <p className="text-[11px] text-slate-500">
                    {t("যোগ হয়েছে", "Added")} {dayLabel(p.created_at.slice(0, 10), lang)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void remove(p.id)}
                  disabled={busy}
                  aria-label={t("পাসকি মুছুন", "Remove passkey")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-1 text-center text-xs text-slate-500">{t("এখনো কোনো পাসকি নেই", "No passkeys yet")}</p>
        )}
        {error && (
          <p role="alert" className="text-center text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy}
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          <Fingerprint className="h-4 w-4" />
          {busy ? t("একটু অপেক্ষা…", "One moment…") : t("এই ফোনের পাসকি যোগ করুন", "Add this phone's passkey")}
        </button>
      </div>
    </Sheet>
  );
}

/** A full backup file of the account, and restoring one (adds only what the account lacks). */
function BackupRestore() {
  const t = useT();
  const router = useRouter();
  const { confirm, toast } = useAppUI();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  function pick(file: File) {
    confirm({
      title: t("ব্যাকআপ থেকে ফেরত আনবেন?", "Restore from this backup?"),
      message: t(
        "ফাইলের যে হিসাবগুলো এই অ্যাকাউন্টে নেই, শুধু সেগুলো যোগ হবে। আগের কিছু মুছবে না, একই হিসাব দুবার হবে না।",
        "Only entries this account doesn't have yet are added. Nothing is deleted and nothing is added twice.",
      ),
      confirmLabel: t("হ্যাঁ, ফেরত আনুন", "Yes, restore"),
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch("/api/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: await file.text() });
          const data: { added?: Record<string, number>; error?: string } = await res.json().catch(() => ({}));
          if (!res.ok || !data.added) {
            toast(
              data.error === "not_backup"
                ? t("এটা My Wallet-এর ব্যাকআপ ফাইল নয়", "That isn't a My Wallet backup file")
                : data.error === "too_large"
                  ? t("ফাইলটা অনেক বড়", "That file is too big")
                  : t("ফেরত আনা গেল না, আবার চেষ্টা করুন", "Couldn't restore, please try again"),
            );
            return;
          }
          const a = data.added;
          const entries = (a.transactions ?? 0) + (a.debts ?? 0) + (a.transfers ?? 0);
          toast(
            entries + (a.goals ?? 0) + (a.recurring ?? 0) + (a.categories ?? 0) === 0
              ? t("নতুন কিছু নেই, সব আগে থেকেই আছে", "Nothing new: it's all here already")
              : t(`${bn(entries)}টি হিসাব ফেরত আনা হয়েছে`, `${entries} ${entries === 1 ? "entry" : "entries"} restored`),
          );
          router.refresh();
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return (
    <div>
      <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("ব্যাকআপ", "Backup")}</h3>
      <div className={`${CARD} divide-y divide-slate-100`}>
        <Row
          icon={DatabaseBackup}
          tile="bg-teal-50 text-teal-700"
          title={t("পুরো ব্যাকআপ ডাউনলোড", "Download a full backup")}
          sub={t("সব হিসাব, বাকি, লক্ষ্য আর সেটিং এক ফাইলে", "All entries, dues, goals and settings in one file")}
          href="/api/backup"
          file
        />
        <Row
          icon={Upload}
          tile="bg-slate-100 text-slate-700"
          title={busy ? t("ফেরত আনা হচ্ছে…", "Restoring…") : t("ব্যাকআপ থেকে ফেরত আনুন", "Restore from a backup")}
          sub={t("আগের ব্যাকআপ ফাইল বেছে নিন", "Choose a backup file")}
          onClick={busy ? undefined : () => fileRef.current?.click()}
        />
        <Row
          icon={FileSpreadsheet}
          tile="bg-emerald-50 text-emerald-700"
          title={t("CSV থেকে হিসাব আনুন", "Import from CSV")}
          sub={t("অন্য অ্যাপ বা ব্যাংক স্টেটমেন্ট থেকে", "From another app or a bank statement")}
          href="/import"
        />
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) pick(file);
        }}
      />
    </div>
  );
}

/** Light, dark, or the phone's setting; applied at once, remembered in this browser. */
function ThemePicker() {
  const t = useT();
  // Null on the server, which cannot know this browser's choice.
  const theme = useSyncExternalStore<Theme | null>(subscribeTheme, getTheme, () => null);
  const option = (value: Theme, label: string, Icon: LucideIcon) => (
    <button
      type="button"
      onClick={() => setTheme(value)}
      aria-pressed={theme === value}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition ${
        theme === value ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
        <Moon className="h-3.5 w-3.5" />
        {t("থিম", "Theme")}
      </h3>
      <div className={`${CARD} flex gap-1 p-1`}>
        {option("light", t("লাইট", "Light"), Sun)}
        {option("dark", t("ডার্ক", "Dark"), Moon)}
        {option("system", t("ফোনের মতো", "System"), SunMoon)}
      </div>
    </div>
  );
}

/** বাংলা / English. The page reloads in the new language, since every screen is built per language. */
function LanguagePicker() {
  const lang = useLang();
  const t = useT();
  const [pending, start] = useTransition();
  const choose = (next: Lang) => {
    if (next === lang || pending) return;
    start(async () => {
      await setLanguage(next);
      window.location.reload();
    });
  };
  const option = (value: Lang, label: string) => (
    <button
      type="button"
      onClick={() => choose(value)}
      aria-pressed={lang === value}
      disabled={pending}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition ${
        lang === value ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      {lang === value && <Check className="h-4 w-4" />}
      {label}
    </button>
  );
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
        <Languages className="h-3.5 w-3.5" />
        {t("ভাষা", "Language")}
      </h3>
      <div className={`${CARD} flex gap-1 p-1`}>
        {option("bn", "বাংলা")}
        {option("en", "English")}
      </div>
    </div>
  );
}

function NameSheet({ name, onClose, onSaved }: { name: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const [value, setValue] = useState(name);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <Sheet title={name ? t("নাম বদলান", "Change name") : t("আপনার নাম দিন", "Add your name")} onClose={onClose} tall={false}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await updateName(value);
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-3 p-5"
      >
        <label htmlFor="fullName" className="block text-xs font-bold text-slate-700">
          {t("নাম (হেডারে ও চ্যাটে দেখাবে)", "Name (shown in the header and chat)")}
        </label>
        <input
          id="fullName"
          autoFocus
          autoComplete="name"
          value={value}
          maxLength={60}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("যেমন: রেজাউল করিম", "e.g. Rezaul Karim")}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
        />
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending || !value.trim()}
          className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

/**
 * A phone account's recovery email: type it, get a 6-digit code there, enter the code. Until the
 * code is entered the old one (if any) stays in use.
 */
function RecoverySheet({ current, onClose, onDone }: { current: string | null; onClose: () => void; onDone: (message: string) => void }) {
  const t = useT();
  const { confirm } = useAppUI();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();

  function send(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    start(async () => {
      const res = await sendRecoveryCode(email).catch(() => null);
      if (!res) return setError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
      if (!res.ok) return setError(res.message);
      setNote(res.message);
      setStep("code");
    });
  }

  function verify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      const res = await verifyRecoveryCode(code).catch(() => null);
      if (!res) return setError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
      if (!res.ok) return setError(res.message);
      onDone(res.message);
    });
  }

  function remove() {
    confirm({
      title: t("রিকভারি ইমেইল মুছবেন?", "Remove the recovery email?"),
      message: t("এরপর পাসওয়ার্ড ভুলে গেলে আর রিসেট করা যাবে না।", "You won't be able to reset a forgotten password after this."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, remove"),
      onConfirm: async () => {
        const res = await removeRecoveryEmail();
        onDone(res.message);
      },
    });
  }

  const field =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

  return (
    <Sheet title={t("রিকভারি ইমেইল", "Recovery email")} onClose={onClose} tall={false}>
      <div className="space-y-3 p-5">
        <p className="text-xs text-slate-500">
          {t(
            "পাসওয়ার্ড ভুলে গেলে লগইন পেজে \"পাসওয়ার্ড ভুলে গেছেন?\" চাপলে এই ইমেইলে নতুন পাসওয়ার্ড দেওয়ার লিংক যাবে।",
            "If you forget your password, \"Forgot password?\" on the login page mails a link to this email to set a new one.",
          )}
        </p>
        {current && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5">
            <span className="min-w-0 truncate text-sm font-bold text-slate-800">{current}</span>
            <button type="button" onClick={remove} disabled={busy} className="shrink-0 text-xs font-bold text-rose-600 disabled:opacity-60">
              {t("মুছুন", "Remove")}
            </button>
          </div>
        )}

        {step === "email" ? (
          <form onSubmit={send} className="space-y-3">
            <label htmlFor="recoveryEmail" className="block text-sm font-bold text-slate-700">
              {current ? t("নতুন ইমেইল", "New email") : t("আপনার ইমেইল", "Your email")}
            </label>
            <input
              id="recoveryEmail"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className={field}
            />
            {error && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy || !email.trim()} className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60">
              {busy ? t("পাঠানো হচ্ছে…", "Sending…") : t("কোড পাঠান", "Send code")}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-3">
            <p role="status" className="text-xs text-emerald-700">
              {note}
            </p>
            <label htmlFor="recoveryCode" className="block text-sm font-bold text-slate-700">
              {t(`${email}-এ পাঠানো ৬ অঙ্কের কোড`, `The 6-digit code sent to ${email}`)}
            </label>
            <input
              id="recoveryCode"
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className={`${field} font-num text-center text-2xl tracking-[0.4em]`}
            />
            {error && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy || code.length !== 6} className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60">
              {busy ? t("যাচাই হচ্ছে…", "Checking…") : t("যাচাই করুন", "Verify")}
            </button>
            <div className="flex justify-between text-xs font-semibold">
              <button type="button" onClick={() => { setStep("email"); setCode(""); setError(""); }} className="text-slate-500">
                {t("ইমেইল বদলান", "Change email")}
              </button>
              <button type="button" onClick={() => send()} disabled={busy} className="text-emerald-700 disabled:opacity-60">
                {t("আবার কোড পাঠান", "Send again")}
              </button>
            </div>
          </form>
        )}
      </div>
    </Sheet>
  );
}
