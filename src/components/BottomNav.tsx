"use client";

import { Home, Mic, PieChart, Target, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AI_PATHS } from "./HeaderBar";

const TABS: { href: string; label: string; icon: LucideIcon; also?: string[] }[] = [
  { href: "/", label: "হোম", icon: Home, also: ["/dues", "/categories"] },
  { href: "/dashboard", label: "বিশ্লেষণ", icon: PieChart },
  { href: "/budget", label: "বাজেট", icon: Target },
  { href: "/account", label: "অ্যাকাউন্ট", icon: UserRound },
];

export default function BottomNav() {
  const pathname = usePathname();
  const aiActive = AI_PATHS.includes(pathname);

  const tab = (t: (typeof TABS)[number]) => {
    const active = pathname === t.href || !!t.also?.some((p) => pathname === p || pathname.startsWith(`${p}/`));
    const Icon = t.icon;
    return (
      <Link
        key={t.href}
        href={t.href}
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
        <span className={`text-[11px] ${active ? "font-bold text-emerald-700" : "font-semibold text-slate-500"}`}>{t.label}</span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="প্রধান নেভিগেশন"
      className="relative z-45 shrink-0 border-t border-slate-900/6 bg-white/88 px-2 pb-2.5 pt-1.5 shadow-[0_-4px_20px_rgba(15,23,42,0.04)] backdrop-blur-lg backdrop-saturate-[1.4] sm:pb-3"
    >
      <div className="grid grid-cols-5 items-end">
        {tab(TABS[0])}
        {tab(TABS[1])}
        <Link
          href="/voice"
          aria-label="AI সহকারী: বলে হিসাব রাখুন"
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
            <Mic className="h-7 w-7" strokeWidth={2.2} />
          </span>
          <span className={`text-[11px] font-bold ${aiActive ? "text-emerald-800" : "text-emerald-700"}`}>AI সহকারী</span>
        </Link>
        {tab(TABS[2])}
        {tab(TABS[3])}
      </div>
    </nav>
  );
}
