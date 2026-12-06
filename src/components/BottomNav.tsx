"use client";

import { Home, PieChart, Plus, Target, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppUI } from "./AppUI";

const TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "হোম", icon: Home },
  { href: "/dashboard", label: "বিশ্লেষণ", icon: PieChart },
  { href: "/budget", label: "বাজেট", icon: Target },
  { href: "/dues", label: "বাকি/পাওনা", icon: Users },
];

export default function BottomNav({ hasOpenDues = false }: { hasOpenDues?: boolean }) {
  const pathname = usePathname();
  const { openEntry } = useAppUI();

  const tab = (t: (typeof TABS)[number]) => {
    const active = pathname === t.href;
    const Icon = t.icon;
    return (
      <Link
        key={t.href}
        href={t.href}
        aria-current={active ? "page" : undefined}
        className={`flex flex-col items-center justify-center py-1 transition ${
          active ? "text-emerald-600" : "text-slate-400 hover:text-slate-700"
        }`}
      >
        <span className="relative">
          <Icon className="h-5 w-5" />
          {t.href === "/dues" && hasOpenDues && (
            <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-amber-500" aria-label="বাকি আছে" />
          )}
        </span>
        <span className={`mt-0.5 text-[11px] ${active ? "font-bold" : "font-semibold"}`}>{t.label}</span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="প্রধান নেভিগেশন"
      className="relative z-45 shrink-0 border-t border-slate-900/6 bg-white/88 px-2 pb-2.5 pt-1.5 shadow-[0_-4px_20px_rgba(15,23,42,0.04)] backdrop-blur-lg backdrop-saturate-[1.4] sm:pb-3"
    >
      <div className="grid grid-cols-5 items-center">
        {tab(TABS[0])}
        {tab(TABS[1])}
        <div className="-mt-7 flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={() => openEntry()}
            aria-label="নতুন হিসাব যোগ করুন"
            className="flex h-14 w-14 items-center justify-center rounded-2xl bg-linear-to-br from-emerald-500 to-teal-700 text-white shadow-lg shadow-emerald-600/35 ring-4 ring-white transition hover:from-emerald-600 hover:to-teal-800 active:scale-95"
          >
            <Plus className="h-7 w-7" strokeWidth={2.5} />
          </button>
          <span className="mt-1 text-[10px] font-bold text-emerald-700">নতুন হিসাব</span>
        </div>
        {tab(TABS[2])}
        {tab(TABS[3])}
      </div>
    </nav>
  );
}
