"use client";

import LineInput from "@/components/LineInput";
import { KeptScreen } from "@/lib/remembered-screens";
import {
  TriangleAlert,
  UserX,
  Bell,
  BellRing,
  EyeOff,
  ShieldCheck,
  CalendarClock,
  CalendarRange,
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
  CircleAlert,
  Clock,
  ShieldAlert,
  Download,
  Upload,
  Languages,
  Lock,
  LogOut,
  Monitor,
  MonitorSmartphone,
  Smartphone,
  MessageSquareX,
  Moon,
  PanelBottom,
  Mic,
  Pencil,
  NotebookPen,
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
import { useStableRouter } from "@/lib/stable-router";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import { DeviceField } from "@/components/DeviceCheck";
import FileLink from "@/components/FileLink";
import { useLang, useT } from "@/components/LangProvider";
import NavCustomizer from "@/components/NavCustomizer";
import { Sheet } from "@/components/Sheet";
import { promptInstall, useInstall } from "@/lib/install";
import { forgetSessionUser } from "@/lib/offline-queue";
import { warmPages } from "@/lib/offline-pages";
import { bioAvailable, checkPin, pinWait, wrongPin, disableBio, enableBio, isValidPin, lockState, removeLock, setPin, subscribeLock } from "@/lib/app-lock";
import { askNotifyPermission, notifySupported } from "@/lib/notify";
import { passkeyError, passkeySupported } from "@/lib/passkey";
import { disablePush, enablePush, pushEnabled, pushSupported } from "@/lib/push";
import { createClient } from "@/lib/supabase/client";
import { bn, dayLabel } from "@/lib/format";
import { maskEmail } from "@/lib/mask-email";
import { getTheme, setTheme, subscribeTheme, type Theme } from "@/lib/theme";
import { hideMoney, setHideMoney, subscribeHideMoney } from "@/lib/hide-money";
import { privateIncomeOn, setPrivateIncome, subscribePrivateIncome, turnOffPrivateIncome } from "@/lib/private-income";
import { getNavLayout, getServerNavLayout, isDefaultNav, subscribeNavLayout } from "@/lib/nav-layout";
import { versionLabel } from "@/lib/app-version";
import { newerBuild, updateNow } from "@/lib/new-version";
import { clearChatHistory } from "../chat-actions";
import { signOutOtherDevices } from "../device-actions";
import { deviceKey, type DeviceInfo } from "@/lib/devices";
import { noticeTime } from "@/lib/notifications";
import { setLanguage, updateName } from "./actions";
import { deleteMyAccount } from "./delete-actions";
import { DELETE_WORD, isDeleteWord } from "@/lib/delete-account";
import { forgetPinPhone } from "@/lib/pin-phone";
import { haptic } from "@/lib/haptic";
import AiSpeedSection from "./AiSpeed";
import { removeRecoveryEmail, sendRecoveryCode, verifyRecoveryCode } from "./recovery-actions";
import type { Lang } from "@/lib/i18n";
import { focusOnOpen } from "@/lib/focus";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

/** A phone account's recovery email, as the Account page shows it. */
export interface RecoveryInfo {
  /** The proven email that gets reset links (null: none yet). */
  email: string | null;
  /** An email whose code was sent and can still be entered. */
  pending: string | null;
  /** Seconds until another code may be sent. */
  resendIn: number;
  triesLeft: number;
}

/** "Later" on the reminder to add a recovery email hides it for this long. */
const NUDGE_KEY = "walletbot:recovery-nudge";
const NUDGE_DAYS = 14;
const nudgeHidden = () => {
  try {
    return Date.now() - Number(localStorage.getItem(NUDGE_KEY) || 0) < NUDGE_DAYS * 86_400_000;
  } catch {
    return false;
  }
};
const nudgeListeners = new Set<() => void>();
const subscribeNudge = (fn: () => void) => {
  nudgeListeners.add(fn);
  return () => nudgeListeners.delete(fn);
};
function hideNudge() {
  try {
    localStorage.setItem(NUDGE_KEY, String(Date.now()));
  } catch {}
  nudgeListeners.forEach((fn) => fn());
}

function Row({
  icon: Icon,
  tile,
  title,
  sub,
  href,
  file = false,
  onClick,
  danger = false,
  badge,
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
  /** A short status pill before the arrow, with its colours. */
  badge?: { text: string; className: string };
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
      {badge && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${badge.className}`}>{badge.text}</span>}
      {!danger && <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />}
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50";
  if (href && file) {
    return (
      // On a phone: the share sheet with the file (components/FileLink).
      <FileLink href={href} name="my-wallet.csv" className={cls}>
        {body}
      </FileLink>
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

function AccountView({
  recovery,
  devices,
  name,
  contact,
  method,
  budgetText,
  salaryText,
}: {
  /** A phone account's recovery email; null for other accounts. */
  recovery: RecoveryInfo | null;
  /** The phones and browsers signed in to this account, last used first. */
  devices: DeviceInfo[];
  name: string;
  contact: string;
  method: string;
  budgetText: string;
  salaryText: string;
}) {
  const { confirm, toast } = useAppUI();
  const t = useT();
  const [checking, setChecking] = useState(false);
  // A new version waiting to come in (it does by itself, once the app is left): the page looks
  // once as it opens, and offers it now only then.
  const [newer, setNewer] = useState(false);
  useEffect(() => {
    let on = true;
    void newerBuild().then((b) => on && setNewer(!!b));
    return () => {
      on = false;
    };
  }, []);
  const [editingName, setEditingName] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const router = useStableRouter();
  // Hidden until read on the phone, so it never flashes up and away.
  const nudgeOff = useSyncExternalStore(subscribeNudge, nudgeHidden, () => true);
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

      {recovery && !recovery.email && !nudgeOff && (
        <section aria-labelledby="recoveryNudge" className="rounded-3xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 id="recoveryNudge" className="text-sm font-bold text-amber-900">
                {t("পাসওয়ার্ড ভুলে গেলে কী হবে?", "What if you forget your password?")}
              </h3>
              <p className="text-xs text-amber-800">
                {recovery.pending
                  ? t("রিকভারি ইমেইলের কোড এখনো দেওয়া হয়নি। কোডটি লিখলে চালু হবে।", "The recovery email's code hasn't been entered yet. Enter it to turn it on.")
                  : t("ফোন নম্বরের অ্যাকাউন্টে রিকভারি ইমেইল ছাড়া পাসওয়ার্ড ফেরত পাওয়া যায় না।", "A phone account can't get its password back without a recovery email.")}
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setRecoveryOpen(true)} className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700">
              {recovery.pending ? t("কোড লিখুন", "Enter the code") : t("ইমেইল যোগ করুন", "Add an email")}
            </button>
            <button type="button" onClick={hideNudge} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-amber-800 transition hover:bg-amber-100">
              {t("পরে", "Later")}
            </button>
          </div>
        </section>
      )}

      <div>
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("হিসাবের সেটিং", "Account settings")}</h3>
        <div className={`${CARD} divide-y divide-slate-100`}>
          <Row icon={Target} tile="bg-emerald-50 text-emerald-700" title={t("মাসের মোট বাজেট", "Monthly budget")} sub={budgetText} href="/budget" />
          <Row icon={Wallet} tile="bg-teal-50 text-teal-600" title={t("মাসিক বেতন (নিজে থেকে যোগ)", "Monthly salary (added automatically)")} sub={salaryText} href="/budget" />
          <Row icon={LayoutGrid} tile="bg-violet-50 text-violet-600" title={t("খাতসমূহ", "Categories")} sub={t("খাত আর ধরন সাজান", "Manage categories and types")} href="/categories" />
          <Row icon={Users} tile="bg-amber-50 text-amber-700" title={t("বাকি ও পাওনা", "Dues")} sub={t("ধার দেওয়া-নেওয়ার তালিকা", "Money you lent and borrowed")} href="/dues" />
          <Row icon={PiggyBank} tile="bg-pink-50 text-pink-600" title={t("সঞ্চয়ের লক্ষ্য", "Savings goals")} sub={t("লক্ষ্য ঠিক করে টাকা জমান", "Set a goal and save towards it")} href="/goals" />
          <Row icon={Landmark} tile="bg-emerald-50 text-emerald-700" title={t("মোট সম্পদ", "Net worth")} sub={t("ওয়ালেট, সম্পদ আর ধার মিলিয়ে", "Wallets, assets and dues together")} href="/worth" />
          <Row icon={NotebookPen} tile="bg-yellow-50 text-yellow-700" title={t("নোট", "Notes")} sub={t("লিখে রাখুন, পরে হিসাবে তুলুন", "Jot things down, add them as entries later")} href="/notes" />
          <Row icon={CalendarRange} tile="bg-rose-50 text-rose-600" title={t("সামনের বিল", "Upcoming bills")} sub={t("আগামী ৩০ দিনে কী কী দিতে হবে", "What is to be paid in the next 30 days")} href="/bills" />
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

      <SecuritySettings recovery={recovery} onRecovery={() => setRecoveryOpen(true)} />

      {devices.length > 0 && <Devices devices={devices} />}

      {recoveryOpen && recovery && (
        <RecoverySheet
          info={recovery}
          onClose={() => {
            setRecoveryOpen(false);
            // A code sent meanwhile shows as waiting in the row.
            router.refresh();
          }}
          onDone={(m) => {
            setRecoveryOpen(false);
            if (m) toast(m);
            // Show the saved (or removed) email in the row now.
            router.refresh();
          }}
        />
      )}

      <ThemePicker />

      <NavSettings />

      <LanguagePicker />

      <AiSpeedSection />

      <form autoComplete="off"
        action="/auth/signout"
        method="post"
        onSubmit={() => {
          removeLock();
          forgetSessionUser();
        }}
        className={CARD}
      >
        <DeviceField />
        <button className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-rose-50">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <LogOut className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold text-rose-600">{t("লগআউট", "Log out")}</span>
        </button>
      </form>

      <button
        type="button"
        onClick={() => setDeleteOpen(true)}
        className="mx-auto flex min-h-11 items-center gap-1.5 px-3 text-xs font-semibold text-slate-500 transition hover:text-rose-600"
      >
        <UserX className="h-3.5 w-3.5" aria-hidden="true" />
        {t("অ্যাকাউন্ট মুছে ফেলুন", "Delete account")}
      </button>
      {deleteOpen && <DeleteAccountSheet onClose={() => setDeleteOpen(false)} />}

      <p className="pt-1 text-center text-[11px] text-slate-400">
        My Wallet · {t("কথা বলেই হিসাব রাখুন", "Keep your accounts just by talking")}
        <br />
        {t("ভার্সন", "Version")} {versionLabel()}
      </p>
      {/* A new version comes by itself (components/SilentUpdate); while one waits, this brings it in now. */}
      {newer && (
        <button
          type="button"
          disabled={checking}
          onClick={async () => {
            setChecking(true);
            const res = await updateNow();
            if (res === "updating") return toast(t("নতুন ভার্সন আনা হচ্ছে…", "Bringing in the new version…"));
            setChecking(false);
            if (res === "latest") setNewer(false);
            toast(res === "latest" ? t("আপনি সর্বশেষ ভার্সনেই আছেন", "You have the latest version") : t("নেট নেই, পরে দেখুন", "No connection; try later"));
          }}
          className="mx-auto -mt-2 block min-h-11 px-3 text-[11px] font-semibold text-emerald-700 disabled:opacity-60"
        >
          {checking ? t("নতুন ভার্সন আনা হচ্ছে…", "Bringing it in…") : t("নতুন ভার্সন এসেছে · এখনই আনুন", "A new version is out · Get it now")}
        </button>
      )}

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
 * The phones and browsers signed in to this account (each notes itself when the app opens), and
 * one button that signs out all but this one: what to press after a "signed in on a new phone"
 * alert that wasn't the owner. The alert opens this card (#devices).
 */
function Devices({ devices }: { devices: DeviceInfo[] }) {
  const t = useT();
  const lang = useLang();
  const { confirm, toast } = useAppUI();
  const router = useStableRouter();
  const mine = useSyncExternalStore(
    () => () => {},
    () => deviceKey(),
    () => null,
  );
  const others = devices.filter((d) => d.key !== mine).length;

  function signOutOthers() {
    confirm({
      title: t("অন্য সব ফোন থেকে বের করবেন?", "Sign out on every other phone?"),
      message: t(
        "এই ফোন ছাড়া বাকি সব ফোন আর ব্রাউজারে আবার পাসওয়ার্ড দিয়ে লগইন করতে হবে। চেনা না লাগলে পরে পাসওয়ার্ডও বদলে নিন।",
        "Every phone and browser but this one will need the password again. If one looked unfamiliar, change the password too.",
      ),
      confirmLabel: t("হ্যাঁ, বের করুন", "Yes, sign them out"),
      onConfirm: async () => {
        const res = await signOutOtherDevices(mine).catch(() => ({ ok: false, message: t("নেট সংযোগ নেই, পরে আবার চেষ্টা করুন", "No connection, try again later") }));
        toast(res.message);
        if (res.ok) router.refresh();
      },
    });
  }

  return (
    <section id="devices" aria-labelledby="devicesTitle" className="scroll-mt-4">
      <h3 id="devicesTitle" className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
        {t("যেসব ফোনে লগইন আছে", "Signed in on")}
      </h3>
      <div className={`${CARD} divide-y divide-slate-100`}>
        <ul className="divide-y divide-slate-100">
          {devices.map((d) => {
            const here = d.key === mine;
            const Icon = /Windows|Mac|Linux|Chromebook/.test(d.label) ? Monitor : Smartphone;
            return (
              <li key={d.id} className="flex items-center gap-3 px-4 py-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${here ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">{d.label}</span>
                  <span className="block text-[11px] text-slate-500">
                    {here ? t("এখন এখানে খোলা", "Open here now") : t(`শেষ খোলা: ${noticeTime(d.seen, lang)}`, `Last opened: ${noticeTime(d.seen, lang)}`)}
                  </span>
                </span>
                {here && <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">{t("এই ফোন", "This phone")}</span>}
              </li>
            );
          })}
        </ul>
        <Row
          icon={MonitorSmartphone}
          tile="bg-rose-50 text-rose-600"
          title={t("অন্য সব ফোন থেকে বের করুন", "Sign out on every other phone")}
          sub={
            others > 0
              ? t(`এই ফোন ছাড়া বাকি ${bn(others)}টিতে আবার পাসওয়ার্ড চাইবে`, `The other ${others} will need the password again`)
              : t("অচেনা কোনো লগইন থাকলে চাপুন", "Press if there is a login you don't know")
          }
          danger
          onClick={signOutOthers}
        />
      </div>
      <p className="mt-2 px-1 text-[11px] text-slate-500">
        {t(
          "নতুন কোনো ফোনে লগইন হলে বাকি ফোনে নোটিফিকেশন আসে (যেগুলোতে রাতের রিমাইন্ডার চালু আছে), আর ঘণ্টির তালিকায় থাকে।",
          "A login on a new phone sends a notification to the others (those with the nightly reminder on) and shows in the bell.",
        )}
      </p>
    </section>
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
function SecuritySettings({ recovery, onRecovery }: { recovery: RecoveryInfo | null; onRecovery: () => void }) {
  const t = useT();
  const { toast } = useAppUI();
  const lock = useSyncExternalStore(subscribeLock, lockState, () => "none" as const);
  const moneyHidden = useSyncExternalStore(subscribeHideMoney, hideMoney, () => true);
  const incomePrivate = useSyncExternalStore(subscribePrivateIncome, privateIncomeOn, () => false);
  const [lockOpen, setLockOpen] = useState(false);
  const [passkeysOpen, setPasskeysOpen] = useState(false);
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
          icon={EyeOff}
          tile="bg-emerald-50 text-emerald-700"
          title={t("হোমে টাকা লুকিয়ে রাখুন", "Hide amounts on home")}
          sub={
            moneyHidden
              ? t("চালু: 👁 চাপলে দেখা যায়, অ্যাপ ছাড়লে আবার লুকায়। বন্ধ করতে চাপুন", "On: tap 👁 to see them, hidden again when you leave. Tap to turn off")
              : t("বন্ধ: চালু করতে চাপুন", "Off: tap to turn on")
          }
          badge={
            moneyHidden
              ? { text: t("চালু", "On"), className: "bg-emerald-100 text-emerald-800" }
              : { text: t("বন্ধ", "Off"), className: "bg-slate-100 text-slate-600" }
          }
          onClick={() => {
            setHideMoney(!moneyHidden);
            toast(moneyHidden ? t("হোমে টাকা এখন দেখা যাবে", "Amounts now show on home") : t("হোমে টাকা লুকানো থাকবে", "Amounts stay hidden on home"));
          }}
        />
        <Row
          icon={ShieldCheck}
          tile="bg-emerald-50 text-emerald-700"
          title={t("আয় গোপন রাখুন", "Keep income private")}
          sub={
            incomePrivate
              ? lock === "none"
                ? t("চালু: সব পাতায় আয় লুকানো, চাপলে দেখায়। অ্যাপ লক দিলে PIN ছাড়া দেখাবে না", "On: income is hidden everywhere and shows on a tap. Set an app lock and it will ask for the PIN")
                : t("চালু: সব পাতায় আয় লুকানো, PIN বা আঙুলের ছাপ দিলে দেখায়", "On: income is hidden everywhere and shows after the PIN or fingerprint")
              : t("বন্ধ: চালু করলে বিশ্লেষণ, বছর, খোঁজ আর রিপোর্টে আয় লুকানো থাকবে", "Off: turn on to hide income in analytics, year, search and the report")
          }
          badge={
            incomePrivate
              ? { text: t("চালু", "On"), className: "bg-emerald-100 text-emerald-800" }
              : { text: t("বন্ধ", "Off"), className: "bg-slate-100 text-slate-600" }
          }
          onClick={() => {
            if (!incomePrivate) {
              setPrivateIncome(true);
              return toast(t("আয় এখন সব পাতায় লুকানো থাকবে", "Income now stays hidden on every screen"));
            }
            // Turning it off shows income, so it goes through the lock like showing it does.
            turnOffPrivateIncome(() => toast(t("আয় এখন দেখা যাবে", "Income now shows")));
          }}
        />
        <Row
          icon={LockKeyhole}
          tile="bg-slate-100 text-slate-600"
          // A phone account logs in with a 6-digit PIN (one made with a password becomes one there).
          title={recovery ? t("লগইন PIN বদলান", "Change login PIN") : t("পাসওয়ার্ড বদলান", "Change password")}
          sub={recovery ? t("মোবাইল নম্বরের সাথে ৬ সংখ্যার PIN", "The 6-digit PIN for your mobile number") : t("নতুন পাসওয়ার্ড দিন", "Set a new password")}
          href="/reset-password"
        />
        {recovery && (
          <Row
            icon={MailCheck}
            tile={recovery.email ? "bg-emerald-50 text-emerald-700" : recovery.pending ? "bg-sky-50 text-sky-700" : "bg-slate-100 text-slate-500"}
            title={t("রিকভারি ইমেইল", "Recovery email")}
            sub={
              recovery.email
                ? maskEmail(recovery.email)
                : recovery.pending
                  ? t(`${maskEmail(recovery.pending)} · কোড দেওয়া বাকি`, `${maskEmail(recovery.pending)} · code not entered yet`)
                  : t("যোগ করা নেই: পাসওয়ার্ড ভুলে গেলে কাজে লাগবে", "Not added: helps if you forget your password")
            }
            badge={
              recovery.email
                ? { text: t("✓ যাচাই করা", "✓ Verified"), className: "bg-emerald-100 text-emerald-800" }
                : recovery.pending
                  ? { text: t("অপেক্ষায়", "Waiting"), className: "bg-sky-50 text-sky-700" }
                  : { text: t("যোগ করুন", "Add"), className: "bg-amber-100 text-amber-800" }
            }
            onClick={onRecovery}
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
      {lockOpen && <LockSheet state={lock} onClose={() => setLockOpen(false)} onDone={(m) => { setLockOpen(false); toast(m); }} />}
    </div>
  );
}

function LockSheet({ state, onClose, onDone }: { state: "none" | "pin" | "bio"; onClose: () => void; onDone: (message: string) => void }) {
  const t = useT();
  const lang = useLang();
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
      // Wrong PINs here count with the lock screen's, so this is no way around its waits.
      const waiting = () => {
        const s = pinWait();
        return s >= 60
          ? t(`অনেকবার ভুল হয়েছে। ${bn(Math.ceil(s / 60), lang)} মিনিট পর আবার চেষ্টা করুন`, `Too many wrong tries. Try again in ${Math.ceil(s / 60)} min`)
          : t(`অনেকবার ভুল হয়েছে। ${bn(s, lang)} সেকেন্ড পর আবার চেষ্টা করুন`, `Too many wrong tries. Try again in ${s} s`);
      };
      if (pinWait() > 0) {
        setValue("");
        return setError(waiting());
      }
      setBusy(true);
      const ok = await checkPin(value);
      setBusy(false);
      if (!ok) {
        wrongPin();
        setValue("");
        return setError(pinWait() > 0 ? waiting() : t("PIN মেলেনি", "Wrong PIN"));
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
        <form autoComplete="off" onSubmit={submit} className="space-y-3 p-5">
          <label htmlFor="lockPin" className="block text-center text-sm font-bold text-slate-700">
            {step === "new" ? t("নতুন PIN দিন (৪-৬ সংখ্যা)", "Choose a PIN (4-6 digits)") : step === "confirm" ? t("PIN আবার দিন", "Enter the PIN again") : t("বর্তমান PIN দিন", "Enter your current PIN")}
          </label>
          <input
            id="lockPin"
            key={step}
            {...focusOnOpen()}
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
  const router = useStableRouter();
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
            Object.values(a).reduce((s, n) => s + (n ?? 0), 0) === 0
              ? t("নতুন কিছু নেই, সব আগে থেকেই আছে", "Nothing new: it's all here already")
              : entries === 0
                ? t("ব্যাকআপ থেকে ফেরত আনা হয়েছে", "Restored from the backup")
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

/** The bottom bar's design and buttons; kept on this phone, like the theme. */
function NavSettings() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const layout = useSyncExternalStore(subscribeNavLayout, getNavLayout, getServerNavLayout);
  const changed = !isDefaultNav(layout);
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
        <PanelBottom className="h-3.5 w-3.5" />
        {t("নিচের বার", "Bottom bar")}
      </h3>
      <div className={CARD}>
        <Row
          icon={PanelBottom}
          tile="bg-emerald-50 text-emerald-700"
          title={t("ডিজাইন ও বোতাম বদলান", "Change design and buttons")}
          sub={t("৫টি ডিজাইন, পছন্দের ৩ থেকে ৭টি বোতাম", "5 designs, 3 to 7 buttons of your choice")}
          badge={changed ? { text: t("নিজের মতো", "Custom"), className: "bg-emerald-100 text-emerald-800" } : undefined}
          onClick={() => setOpen(true)}
        />
      </div>
      {open && <NavCustomizer onClose={() => setOpen(false)} />}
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
      // The kept offline pages are in the old language: fetch them again.
      warmPages({ full: true });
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
      <form autoComplete="off"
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
        <LineInput
          id="fullName"
          {...focusOnOpen()}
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

/** Bangla digits typed on a Bangla keyboard count as the same digits. */
const toLatinDigits = (v: string) => v.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).replace(/\D/g, "");

/**
 * Six boxes for a 6-digit code, drawn over ONE real input. Each phone keyboard types, deletes,
 * pastes and autofills into a plain input the same way; separate inputs per digit break on
 * Android, whose keyboards send no usable Backspace key and type into a selected box unevenly.
 */
function CodeBoxes({
  value,
  onChange,
  invalid,
  disabled,
  label,
}: {
  value: string;
  onChange: (code: string) => void;
  invalid: boolean;
  disabled: boolean;
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);

  // The keyboard takes half the screen as it opens: bring the boxes (and what's under them) up
  // into the part still showing, once it has opened.
  function showBoxes() {
    setTimeout(() => wrap.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 350);
  }

  // Opened on the code step, or cleared after a wrong code: ready to type.
  useEffect(() => {
    if (!disabled && value === "") input.current?.focus();
  }, [disabled, value]);

  // Typing always goes on at the end: a tap in the middle doesn't put the caret there.
  function caretToEnd(el: HTMLInputElement) {
    const end = el.value.length;
    if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end);
  }

  return (
    <div ref={wrap} className="relative mx-auto w-fit scroll-my-24">
      {/* Never selectable: a long press would paint a selection over a digit. */}
      <div aria-hidden="true" className="flex gap-2 select-none">
        {Array.from({ length: 6 }, (_, i) => {
          const digit = value[i] ?? "";
          const current = focused && !disabled && !invalid && i === Math.min(value.length, 5);
          return (
            <span
              key={i}
              className={`font-num flex h-14 w-11 items-center justify-center rounded-2xl border-2 text-2xl font-bold transition ${disabled ? "opacity-60" : ""} ${
                invalid
                  ? "border-rose-300 bg-rose-50 text-rose-700"
                  : current
                    ? "border-emerald-500 bg-white ring-4 ring-emerald-100"
                    : digit
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-slate-50"
              }`}
            >
              {digit || (current && <span className="h-6 w-0.5 animate-pulse rounded bg-emerald-600" />)}
            </span>
          );
        })}
      </div>
      <input
        ref={input}
        value={value}
        disabled={disabled}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        aria-label={label}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(toLatinDigits(e.target.value).slice(0, 6))}
        onFocus={(e) => {
          setFocused(true);
          caretToEnd(e.target);
          showBoxes();
        }}
        onBlur={() => setFocused(false)}
        onSelect={(e) => caretToEnd(e.currentTarget)}
        // 16px text: iPhone doesn't zoom in on it. Invisible, but it takes every tap on the boxes.
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent opacity-0 outline-hidden select-none [-webkit-tap-highlight-color:transparent]"
      />
    </div>
  );
}

/**
 * A phone account's recovery email: type it, get a 6-digit code there, enter the code. Until the
 * code is entered the old one (if any) stays in use. A code sent earlier and still good opens
 * straight on the code step.
 */
function RecoverySheet({ info, onClose, onDone }: { info: RecoveryInfo; onClose: () => void; onDone: (message: string) => void }) {
  const t = useT();
  const lang = useLang();
  const { confirm } = useAppUI();
  const [email, setEmail] = useState(info.pending ?? "");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code" | "done">(info.pending ? "code" : "email");
  const [error, setError] = useState("");
  const [wrong, setWrong] = useState<number | null>(null);
  const [dead, setDead] = useState(false);
  const [note, setNote] = useState("");
  const [savedEmail, setSavedEmail] = useState("");
  const [resendAt, setResendAt] = useState(() => (info.resendIn ? Date.now() + info.resendIn * 1000 : 0));
  const [now, setNow] = useState(() => Date.now());
  const [busy, start] = useTransition();
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    if (!resendIn) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [resendIn]);

  const clock = (s: number) => `${bn(Math.floor(s / 60), lang)}:${bn(s % 60, lang).padStart(2, bn(0, lang))}`;

  function send(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    start(async () => {
      const res = await sendRecoveryCode(email).catch(() => null);
      if (!res) return setError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
      if (res.resendIn) {
        setResendAt(Date.now() + res.resendIn * 1000);
        setNow(Date.now());
      }
      if (!res.ok) return setError(res.message);
      setNote(res.message);
      setCode("");
      setWrong(null);
      setDead(false);
      setStep("code");
    });
  }

  function verify(full: string) {
    if (busy || full.length !== 6) return;
    setError("");
    start(async () => {
      const res = await verifyRecoveryCode(full).catch(() => null);
      if (!res) return setError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
      if (!res.ok) {
        setError(res.message);
        setNote("");
        setWrong(res.triesLeft ?? null);
        setDead(!!res.dead);
        setCode("");
        return;
      }
      setSavedEmail(res.email ?? email);
      setStep("done");
    });
  }

  function typeCode(next: string) {
    setCode(next);
    if (wrong !== null || error) {
      setWrong(null);
      setError("");
    }
    // The last digit sends it: no extra tap needed.
    if (next.length === 6) verify(next);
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
  const primary = "w-full rounded-2xl bg-emerald-600 py-3.5 text-base font-bold text-white transition hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500";

  if (step === "done") {
    return (
      <Sheet title={t("রিকভারি ইমেইল", "Recovery email")} onClose={() => onDone("")} tall={false}>
        <div className="space-y-5 p-5 text-center">
          <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="h-8 w-8" strokeWidth={3} />
            </span>
          </span>
          <div className="space-y-1.5">
            <p role="status" className="text-xl font-bold text-slate-900">
              {t("রিকভারি ইমেইল চালু হয়েছে", "Recovery email is on")}
            </p>
            <p className="text-sm text-slate-600">
              {t(
                "পাসওয়ার্ড ভুলে গেলে লগইন পেজে \"পাসওয়ার্ড ভুলে গেছেন?\" চাপুন। রিসেট লিংক এই ইমেইলে যাবে।",
                "If you forget your password, tap \"Forgot password?\" on the login page. The reset link will come to this email.",
              )}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left">
            <MailCheck className="h-5 w-5 shrink-0 text-emerald-700" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-900">{savedEmail}</span>
              <span className="block text-xs text-emerald-700">{t("যাচাই করা হয়েছে · আজ", "Verified · today")}</span>
            </span>
          </div>
          <ul className="space-y-2 text-left text-sm text-slate-700">
            <li className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              {t("এই ইমেইলে একটা নিশ্চিত করার মেইলও যাচ্ছে", "A confirmation mail is on its way to this email too")}
            </li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              {t("অ্যাকাউন্ট পেজে সবসময় দেখা যাবে", "You'll always see it on the Account page")}
            </li>
          </ul>
          <button type="button" onClick={() => onDone("")} className={primary}>
            {t("ঠিক আছে", "Done")}
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={t("রিকভারি ইমেইল", "Recovery email")} onClose={onClose} tall={false}>
      {step === "email" ? (
        <form autoComplete="off" onSubmit={send} className="space-y-3 p-5">
          <p className="text-xs text-slate-500">
            {t(
              "পাসওয়ার্ড ভুলে গেলে লগইন পেজে \"পাসওয়ার্ড ভুলে গেছেন?\" চাপলে এই ইমেইলে নতুন পাসওয়ার্ড দেওয়ার লিংক যাবে।",
              "If you forget your password, \"Forgot password?\" on the login page mails a link to this email to set a new one.",
            )}
          </p>
          {info.email && (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
              <MailCheck className="h-4 w-4 shrink-0 text-emerald-700" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-800">{info.email}</span>
                <span className="block text-[11px] font-semibold text-emerald-700">{t("✓ যাচাই করা, এখন চালু", "✓ Verified, in use")}</span>
              </span>
              <button type="button" onClick={remove} disabled={busy} className="shrink-0 px-1 py-2 text-xs font-bold text-rose-600 disabled:opacity-60">
                {t("মুছুন", "Remove")}
              </button>
            </div>
          )}
          <label htmlFor="recoveryEmail" className="block text-sm font-bold text-slate-700">
            {info.email ? t("নতুন ইমেইল", "New email") : t("আপনার ইমেইল", "Your email")}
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
          <button type="submit" disabled={busy || !email.trim()} className={primary}>
            {busy ? t("পাঠানো হচ্ছে…", "Sending…") : t("কোড পাঠান", "Send code")}
          </button>
        </form>
      ) : (
        <div className="space-y-5 p-5 [@media(max-height:640px)]:space-y-3 [@media(max-height:640px)]:pt-3">
          {/* Left out when the keyboard leaves little room, so the boxes and the button still show. */}
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 [@media(max-height:640px)]:hidden">
            <MailCheck className="h-8 w-8" />
          </span>
          <div className="space-y-1 text-center">
            <p className="text-xl font-bold text-slate-900">{t("ইমেইলে কোড পাঠানো হয়েছে", "We emailed you a code")}</p>
            <p className="text-sm text-slate-600">
              {t("৬ সংখ্যার কোডটি লিখুন। পাঠানো হয়েছে", "Enter the 6-digit code sent to")}
              <span className="block truncate font-bold text-slate-900">{maskEmail(email)}</span>
            </p>
          </div>

          <div className="space-y-2.5">
            <CodeBoxes value={code} onChange={typeCode} invalid={wrong !== null || dead} disabled={busy || dead} label={t("যাচাই কোড", "Verification code")} />
            {error ? (
              <div role="alert" className="flex gap-2.5 rounded-2xl bg-rose-50 px-3.5 py-3">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-rose-700">{error}</span>
                  {wrong !== null && !dead && (
                    <span className="block text-xs text-rose-700">
                      {t(`আর ${bn(wrong, lang)} বার চেষ্টা করা যাবে। আবার লিখুন।`, `${wrong} ${wrong === 1 ? "try" : "tries"} left. Type it again.`)}
                    </span>
                  )}
                </span>
              </div>
            ) : (
              <p role="status" className="text-center text-xs text-slate-500">
                {busy ? t("যাচাই হচ্ছে…", "Checking…") : note || t("কপি করা কোড পেস্ট করলে সব ঘর একসাথে ভরে যাবে", "Paste a copied code to fill every box at once")}
              </p>
            )}
          </div>

          {dead ? (
            <button type="button" onClick={() => send()} disabled={busy || resendIn > 0} className={primary}>
              {resendIn > 0 ? t(`নতুন কোড পাঠানো যাবে ${clock(resendIn)} পরে`, `New code in ${clock(resendIn)}`) : t("নতুন কোড পাঠান", "Send a new code")}
            </button>
          ) : (
            <button type="button" onClick={() => verify(code)} disabled={busy || code.length !== 6} className={primary}>
              {busy ? t("যাচাই হচ্ছে…", "Checking…") : t("যাচাই করুন", "Verify")}
            </button>
          )}

          <div className="space-y-1 text-center">
            {!dead &&
              (resendIn > 0 ? (
                <p className="flex items-center justify-center gap-1.5 text-sm text-slate-600">
                  <Clock className="h-4 w-4 text-slate-400" />
                  {t("আবার পাঠানো যাবে", "Send again in")} <span className="font-num font-bold text-slate-900">{clock(resendIn)}</span> {t("পরে", "")}
                </p>
              ) : (
                <button type="button" onClick={() => send()} disabled={busy} className="px-2 py-2.5 text-sm font-bold text-emerald-700 disabled:opacity-60">
                  {t("আবার কোড পাঠান", "Send the code again")}
                </button>
              ))}
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setCode("");
                setError("");
                setWrong(null);
                setDead(false);
              }}
              className="block w-full px-2 py-2.5 text-sm font-semibold text-slate-500"
            >
              {t("ইমেইল বদলান", "Change email")}
            </button>
            <p className="text-[11px] text-slate-500">{t("কোড ১০ মিনিট কাজ করবে · Spam ফোল্ডারও দেখুন", "The code works for 10 minutes · check Spam too")}</p>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** The screen, drawn at once from what it showed last time and then fresh (lib/remembered-screens). */
export default function AccountClient({ data }: { data: Promise<import("react").ComponentProps<typeof AccountView>> }) {
  return <KeptScreen screen={"account"} data={data} view={accountView} />;
}
const accountView = (props: import("react").ComponentProps<typeof AccountView>) => <AccountView {...props} />;

/**
 * Deleting the account for good: what goes is said first, a backup offered, and the word typed to
 * confirm (DELETE_WORD). Once deleted, this phone forgets the account too (its lock, its kept
 * number, its waiting changes) and goes to the login page, which wipes the kept copies.
 */
function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [word, setWord] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const ready = isDeleteWord(word);

  function confirmDelete() {
    setError("");
    if (!navigator.onLine) return setError(t("এটার জন্য নেট লাগবে।", "This needs a connection."));
    start(async () => {
      const res = await deleteMyAccount(word).catch(() => ({ ok: false, message: t("নেট সংযোগ নেই, পরে আবার চেষ্টা করুন", "No connection, try again later") }));
      if (!res.ok) {
        haptic("error");
        setError(res.message);
        return;
      }
      haptic("delete");
      removeLock();
      forgetSessionUser();
      forgetPinPhone();
      window.location.replace("/login");
    });
  }

  const goes = [
    t("সব হিসাব, ধার-দেনা, বাজেট, লক্ষ্য, কিস্তি আর নোট", "Every entry, due, budget, goal, installment and note"),
    t("রসিদের ছবি আর সব সেটিং", "Receipt photos and all settings"),
    t("যে পারিবারিক হিসাবের মালিক আপনি, সেটা সব সদস্যের জন্য মুছে যাবে; অন্যদের হিসাবে আপনার লেখাগুলোও", "Shared family ledgers you own, for all their members; and what you wrote in others'"),
    t("এই নম্বর, ইমেইল বা Google দিয়ে লগইন; পরে খুললে নতুন খালি অ্যাকাউন্ট হবে", "Logging in with this number, email or Google; signing up again starts an empty account"),
  ];

  return (
    <Sheet title={t("অ্যাকাউন্ট মুছে ফেলবেন?", "Delete your account?")} onClose={pending ? () => undefined : onClose} tall={false}>
      <div className="space-y-4 p-5">
        <div className="flex gap-3 rounded-2xl bg-rose-50 p-3.5">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-rose-800">
            {t("এটা আর ফেরানো যাবে না। নিচের সবকিছু চিরতরে মুছে যাবে:", "This can't be undone. All of this goes for good:")}
          </p>
        </div>
        <ul className="space-y-1.5 pl-1 text-sm leading-relaxed text-slate-700">
          {goes.map((g) => (
            <li key={g} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" aria-hidden="true" />
              {g}
            </li>
          ))}
        </ul>
        <FileLink
          href="/api/backup"
          name="my-wallet-backup.json"
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
        >
          <DatabaseBackup className="h-4 w-4" aria-hidden="true" />
          {t("আগে ব্যাকআপ নিয়ে রাখুন", "Download a backup first")}
        </FileLink>
        <div className="space-y-1.5">
          <label htmlFor="delete-word" className="block text-sm text-slate-600">
            {lang === "en" ? (
              <>
                To confirm, type <b className="text-slate-900">{DELETE_WORD.en}</b>
              </>
            ) : (
              <>
                নিশ্চিত করতে লিখুন: <b className="text-slate-900">{DELETE_WORD.bn}</b>
              </>
            )}
          </label>
          <LineInput
            id="delete-word"
            value={word}
            onChange={(e) => {
              setWord(e.target.value);
              setError("");
            }}
            disabled={pending}
            autoCapitalize="characters"
            className="w-full rounded-2xl border-[1.5px] border-slate-200 bg-white px-4 py-3 text-base outline-none transition focus:border-rose-400"
          />
        </div>
        {error && (
          <p role="alert" className="text-center text-sm font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={confirmDelete}
          disabled={!ready || pending}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 text-sm font-bold text-white transition hover:bg-rose-700 disabled:opacity-45"
        >
          <UserX className="h-4 w-4" aria-hidden="true" />
          {pending ? t("মুছে ফেলা হচ্ছে…", "Deleting…") : t("চিরতরে মুছে ফেলুন", "Delete for good")}
        </button>
        <button type="button" onClick={onClose} disabled={pending} className="block min-h-11 w-full text-sm font-semibold text-slate-500">
          {t("থাক, মুছব না", "Keep my account")}
        </button>
      </div>
    </Sheet>
  );
}
