"use client";

import { Bell, BellRing, ChevronDown, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { currentMonth, isMonth, money, shiftMonth, shortMonth } from "@/lib/format";
import { Modal } from "./Sheet";
import { useLang, useT } from "./LangProvider";

export interface BudgetAlert {
  name: string;
  pct: number;
  spent: number;
  budget: number;
}

/** Pages where the AI screen takes the whole space, header included. */
export const AI_PATHS = ["/voice", "/chat"];

export default function HeaderBar({
  name,
  hasName,
  alerts,
}: {
  /** The user's name, or their phone/email when they have not given one. */
  name: string;
  hasName: boolean;
  alerts: BudgetAlert[];
}) {
  const t = useT();
  const pathname = usePathname();
  const [alertsOpen, setAlertsOpen] = useState(false);

  if (AI_PATHS.includes(pathname)) return null;

  const initials = hasName ? [...name].slice(0, 2).join("") : null;

  // The header's backdrop blur makes it the containing block of positioned children,
  // so the alerts dialog is rendered next to it, not inside it.
  return (
    <>
      <header className="relative z-20 shrink-0 touch-none border-b border-slate-100 bg-white/82 px-4 pb-3 pt-3 backdrop-blur-[14px] backdrop-saturate-[1.4]">
        <div className="flex items-center justify-between gap-2">
          <Link href="/account" aria-label={`${t("অ্যাকাউন্ট খুলুন", "Open account")}${name ? `: ${name}` : ""}`} className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-emerald-600 to-teal-700 text-base font-bold text-white shadow-sm">
              {initials ?? <UserRound className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-medium leading-none text-slate-400">{t("আসসালামু আলাইকুম,", "Hello,")}</p>
              <h1 className={`mt-0.5 truncate font-bold text-slate-900 ${hasName ? "text-base" : "font-num text-sm"}`}>
                {name || t("স্বাগতম", "Welcome")}
              </h1>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <MonthSelect />

            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              aria-label={
                alerts.length
                  ? t(`নোটিফিকেশন, ${alerts.length}টি সতর্কতা`, `Notifications, ${alerts.length} ${alerts.length === 1 ? "alert" : "alerts"}`)
                  : t("নোটিফিকেশন", "Notifications")
              }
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
        <Modal label={t("বাজেট ও হিসাব বার্তা", "Budget alerts")} onClose={() => setAlertsOpen(false)}>
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <BellRing className="h-4 w-4" />
            </div>
            <h3 className="text-base font-bold text-slate-900">{t("বাজেট ও হিসাব বার্তা", "Budget alerts")}</h3>
          </div>
          <div className="no-scrollbar max-h-60 space-y-2 overflow-y-auto text-xs">
            {alerts.length === 0 ? (
              <div className="rounded-xl bg-emerald-50 p-3 font-medium text-emerald-800">
                {t("সব খাতের খরচ নির্ধারিত বাজেটের মধ্যেই আছে!", "Every category is within its budget!")}
              </div>
            ) : (
              alerts.map((a) => (
                <div
                  key={a.name}
                  className={`rounded-xl border p-3 ${a.pct >= 100 ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}
                >
                  <span className="block font-bold">
                    {t(`${a.name}: বাজেটের ${Math.round(a.pct)}% খরচ হয়েছে`, `${a.name}: ${Math.round(a.pct)}% of budget spent`)}
                  </span>
                  <span className="font-num text-[11px]">
                    {t("ব্যয়", "Spent")} {money(a.spent)} / {t("সীমা", "Limit")} {money(a.budget)}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <Link href="/budget" onClick={() => setAlertsOpen(false)} className="text-xs font-semibold text-emerald-700 hover:underline">
              {t("বাজেট দেখুন", "View budget")}
            </Link>
            <button type="button" onClick={() => setAlertsOpen(false)} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700">
              {t("ঠিক আছে", "OK")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function MonthSelect() {
  const t = useT();
  const lang = useLang();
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
        aria-label={t("মাস নির্বাচন", "Select month")}
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          // A month replaces any from–to range picked on the analytics page.
          next.delete("from");
          next.delete("to");
          if (e.target.value === now) next.delete("m");
          else next.set("m", e.target.value);
          const q = next.toString();
          router.push(q ? `${pathname}?${q}` : pathname);
        }}
        className="cursor-pointer appearance-none rounded-xl border border-emerald-200/70 bg-emerald-50 py-1.5 pl-2.5 pr-6 text-xs font-semibold text-emerald-800 focus:outline-hidden"
      >
        {months.map((x) => (
          <option key={x} value={x}>
            {shortMonth(x, lang)}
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
