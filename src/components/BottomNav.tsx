"use client";

import { Home, MessageCircle, PieChart, Target, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { T } from "@/lib/i18n";
import { AI_PATHS } from "./HeaderBar";
import { useT } from "./LangProvider";

const TABS = (t: T): { href: string; label: string; icon: LucideIcon; also?: string[] }[] => [
  { href: "/", label: t("হোম", "Home"), icon: Home, also: ["/dues", "/categories", "/recurring", "/search", "/goals", "/notes", "/zakat", "/balance", "/emi", "/split"] },
  { href: "/dashboard", label: t("বিশ্লেষণ", "Analytics"), icon: PieChart, also: ["/calendar", "/year"] },
  { href: "/budget", label: t("বাজেট", "Budget"), icon: Target, also: ["/events"] },
  { href: "/account", label: t("অ্যাকাউন্ট", "Account"), icon: UserRound, also: ["/import"] },
];

export default function BottomNav() {
  const t = useT();
  const tabs = TABS(t);
  const pathname = usePathname();
  const aiActive = AI_PATHS.includes(pathname);

  const tab = (x: (typeof tabs)[number]) => {
    const active = pathname === x.href || !!x.also?.some((p) => pathname === p || pathname.startsWith(`${p}/`));
    const Icon = x.icon;
    return (
      <Link
        key={x.href}
        href={x.href}
        aria-current={active ? "page" : undefined}
        className="group flex flex-col items-center justify-center gap-0.5 py-1"
      >
        <span
          className={`flex h-8 w-14 items-center justify-center rounded-full transition ${
            active ? "bg-emerald-100 text-emerald-700" : "text-slate-400 group-hover:text-slate-700"
          }`}
        >
          <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
        </span>
        <span className={`text-[11px] ${active ? "font-bold text-emerald-700" : "font-semibold text-slate-500"}`}>{x.label}</span>
      </Link>
    );
  };

  return (
    <nav
      data-main-nav
      aria-label={t("প্রধান নেভিগেশন", "Main navigation")}
      className="relative z-45 shrink-0 touch-none border-t border-slate-900/6 bg-white/88 px-2 pb-2.5 pt-1.5 shadow-[0_-4px_20px_rgba(15,23,42,0.04)] backdrop-blur-lg backdrop-saturate-[1.4] sm:pb-3"
    >
      <div className="grid grid-cols-5 items-end">
        {tab(tabs[0])}
        {tab(tabs[1])}
        <Link
          href="/chat"
          aria-label={t("AI চ্যাট: লিখে বা বলে হিসাব রাখুন", "AI chat: track by typing or voice")}
          aria-current={aiActive ? "page" : undefined}
          className="-mt-8 flex flex-col items-center justify-center gap-1"
        >
          <span
            className={`flex h-15 w-15 items-center justify-center rounded-full text-white shadow-lg ring-4 ring-white transition active:scale-95 ${
              aiActive
                ? "bg-emerald-800 shadow-emerald-900/30"
                : "bg-linear-to-br from-emerald-500 to-teal-700 shadow-emerald-600/35 hover:from-emerald-600 hover:to-teal-800"
            }`}
          >
            <MessageCircle className="h-7 w-7" strokeWidth={2.2} />
          </span>
          <span className={`text-[11px] font-bold ${aiActive ? "text-emerald-800" : "text-emerald-700"}`}>
            {t("AI চ্যাট", "AI chat")}
          </span>
        </Link>
        {tab(tabs[2])}
        {tab(tabs[3])}
      </div>
    </nav>
  );
}
