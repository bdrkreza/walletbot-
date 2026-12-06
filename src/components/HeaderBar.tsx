"use client";

import { Bell, BellRing, ChevronDown, LogOut, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { currentMonth, isMonth, money, shiftMonth, shortMonth } from "@/lib/format";
import { Modal } from "./Sheet";

export interface BudgetAlert {
  name: string;
  pct: number;
  spent: number;
  budget: number;
}

/** Pages where the AI screen takes the whole space, header included. */
export const AI_PATHS = ["/voice", "/chat"];

export default function HeaderBar({ name, alerts }: { name: string; alerts: BudgetAlert[] }) {
  const pathname = usePathname();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  if (AI_PATHS.includes(pathname)) return null;

  const initials = [...(name || "আমি")].slice(0, 2).join("");

  // The header's backdrop blur makes it the containing block of positioned children,
  // so overlays that must cover the whole app are rendered next to it, not inside it.
  return (
    <>
      {menuOpen && (
        <button type="button" aria-label="মেনু বন্ধ করুন" onClick={() => setMenuOpen(false)} className="absolute inset-0 z-15 cursor-default" />
      )}
      <header className="relative z-20 shrink-0 border-b border-slate-100 bg-white/82 px-4 pb-3 pt-3 backdrop-blur-[14px] backdrop-saturate-[1.4]">
        <div className="flex items-center justify-between gap-2">
          <div className="relative flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="অ্যাকাউন্ট মেনু"
              aria-expanded={menuOpen}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-emerald-600 to-teal-700 text-base font-bold text-white shadow-sm"
            >
              {initials}
            </button>
            {menuOpen && (
              <>
                <div role="menu" className="absolute left-0 top-12 z-40 w-44 rounded-2xl border border-slate-200 bg-white p-1.5 text-sm shadow-xl">
                  <form action="/auth/signout" method="post">
                    <button role="menuitem" className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-rose-600 hover:bg-rose-50">
                      <LogOut className="h-4 w-4" />
                      লগআউট
                    </button>
                  </form>
                </div>
              </>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-medium leading-none text-slate-400">আসসালামু আলাইকুম,</p>
              <h1 className="mt-0.5 truncate text-base font-bold text-slate-900">{name || "স্বাগতম"}</h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <MonthSelect />

            <Link
              href="/voice"
              aria-label="AI সহকারী খুলুন"
              className="rounded-xl bg-emerald-600 p-2 text-white transition hover:bg-emerald-700"
            >
              <Sparkles className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              aria-label={alerts.length ? `নোটিফিকেশন, ${alerts.length}টি সতর্কতা` : "নোটিফিকেশন"}
              className="relative rounded-xl bg-slate-100 p-2 text-slate-700 transition hover:bg-slate-200/80"
            >
              <Bell className="h-4 w-4" />
              {alerts.length > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </button>
          </div>
        </div>
      </header>
      {alertsOpen && (
        <Modal label="বাজেট ও হিসাব বার্তা" onClose={() => setAlertsOpen(false)}>
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <BellRing className="h-4 w-4" />
            </div>
            <h3 className="text-base font-bold text-slate-900">বাজেট ও হিসাব বার্তা</h3>
          </div>
          <div className="no-scrollbar max-h-60 space-y-2 overflow-y-auto text-xs">
            {alerts.length === 0 ? (
              <div className="rounded-xl bg-emerald-50 p-3 font-medium text-emerald-800">
                সব খাতের খরচ নির্ধারিত বাজেটের মধ্যেই আছে!
              </div>
            ) : (
              alerts.map((a) => (
                <div
                  key={a.name}
                  className={`rounded-xl border p-3 ${a.pct >= 100 ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}
                >
                  <span className="block font-bold">
                    {a.name}: বাজেটের {Math.round(a.pct)}% খরচ হয়েছে
                  </span>
                  <span className="font-num text-[11px]">
                    ব্যয় {money(a.spent)} / সীমা {money(a.budget)}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <Link href="/budget" onClick={() => setAlertsOpen(false)} className="text-xs font-semibold text-emerald-700 hover:underline">
              বাজেট দেখুন
            </Link>
            <button type="button" onClick={() => setAlertsOpen(false)} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white">
              ঠিক আছে
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function MonthSelect() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const now = currentMonth();
  const m = params.get("m");
  const value = isMonth(m) ? m : now;
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(now, -i));
  if (!months.includes(value)) months.push(value);

  return (
    <div className="relative">
      <select
        aria-label="মাস নির্বাচন"
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          if (e.target.value === now) next.delete("m");
          else next.set("m", e.target.value);
          const q = next.toString();
          router.push(q ? `${pathname}?${q}` : pathname);
        }}
        className="cursor-pointer appearance-none rounded-xl border border-emerald-200/70 bg-emerald-50 py-1.5 pl-2.5 pr-6 text-xs font-semibold text-emerald-800 focus:outline-hidden"
      >
        {months.map((x) => (
          <option key={x} value={x}>
            {shortMonth(x)}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-700" />
    </div>
  );
}

/** Placeholder while the header's data loads; nothing on the AI screens. */
export function HeaderFallback() {
  const pathname = usePathname();
  if (AI_PATHS.includes(pathname)) return null;
  return <div className="h-16.25 shrink-0 border-b border-slate-100 bg-white/82" />;
}
