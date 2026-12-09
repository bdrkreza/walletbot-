"use client";

import {
  CalendarClock,
  Check,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Languages,
  LogOut,
  MessageSquareX,
  Moon,
  Mic,
  Pencil,
  PiggyBank,
  Search,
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
import { useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { promptInstall, useInstall } from "@/lib/install";
import { getTheme, setTheme, subscribeTheme, type Theme } from "@/lib/theme";
import { clearChatHistory } from "../chat-actions";
import { setLanguage, updateName } from "./actions";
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
  name,
  contact,
  method,
  budgetText,
  salaryText,
}: {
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

      <InstallApp />

      <ThemePicker />

      <LanguagePicker />

      <form action="/auth/signout" method="post" className={CARD}>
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
