"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useCatalog } from "@/components/CatalogProvider";
import CatIcon from "@/components/CatIcon";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { bn, currentMonth, dayLabel, money, monthLabel, monthRange, shiftMonth } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { usePeriodSwipe } from "@/lib/use-period-swipe";
import { useLocalEntries } from "@/lib/use-local-entries";
import { usePendingRows } from "@/components/use-pending-rows";

/** Bangladesh's week starts on Saturday. */
const WEEK_BN = ["শনি", "রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র"];
const WEEK_EN = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

/** Five steps of the blue ramp (globals.css), light for little and dark for a lot. */
const STEPS = ["var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)", "var(--heat-5)"];

/** Where a month's calendar lives; this month has the plain address, which the app keeps offline. */
function monthHref(month: string) {
  return month === currentMonth() ? "/calendar" : `/calendar?m=${month}`;
}

function CalendarView({ month, rows: serverRows, today }: { month: string; rows: TxRow[]; today: string }) {
  // The month's spending, from the copy kept on the phone when it is as new (lib/use-local-entries).
  const kept = useLocalEntries(month, serverRows);
  // With what waits on this phone to be sent laid over (components/use-pending-rows).
  const { rows: all } = usePendingRows(kept, ...monthRange(month));
  const rows = useMemo(() => all.filter((r) => r.kind === "expense"), [all]);
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const [picked, setPicked] = useState<string | null>(rows.some((r) => r.occurred_on === today) ? today : null);

  const byDay = new Map<string, number>();
  for (const r of rows) byDay.set(r.occurred_on, (byDay.get(r.occurred_on) ?? 0) + r.amount);
  const max = Math.max(0, ...byDay.values());
  const total = rows.reduce((a, r) => a + r.amount, 0);

  const [y, m] = month.split("-").map(Number);
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // getUTCDay: 0 = Sunday ... 6 = Saturday; with Saturday first, Saturday is column 0.
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 1) % 7;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const spentDays = [...byDay.values()].filter((v) => v > 0).length;

  const step = (v: number) => (v <= 0 || max === 0 ? -1 : Math.min(4, Math.floor((v / max) * 5 - 1e-9)));
  const dayRows = picked ? rows.filter((r) => r.occurred_on === picked) : [];
  const isNow = month === currentMonth();
  const card = useRef<HTMLDivElement>(null);
  // Left for the month after (none after this one), right for the month before.
  const swipe = usePeriodSwipe(card, (step) => (step === 1 && isNow ? null : monthHref(shiftMonth(month, step))));

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3" {...swipe.bind}>
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">{t("খরচের ক্যালেন্ডার", "Spending calendar")}</h2>
        <div className="flex items-center gap-1">
          <Link
            href={monthHref(shiftMonth(month, -1))}
            replace
            scroll={false}
            onClick={swipe.arrow(-1)}
            aria-label={t("আগের মাস", "Previous month")} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="min-w-24 text-center text-xs font-bold text-slate-700">{monthLabel(month, lang)}</span>
          {isNow ? (
            <span className="p-1.5 text-slate-200" aria-hidden="true">
              <ChevronRight className="h-4 w-4" />
            </span>
          ) : (
            <Link
              href={monthHref(shiftMonth(month, 1))}
              replace
              scroll={false}
              onClick={swipe.arrow(1)}
              aria-label={t("পরের মাস", "Next month")} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      <div ref={card} className="card-shadow touch-pan-y rounded-3xl border border-slate-900/6 bg-white p-3.5">
        <div className="mb-3 flex items-baseline justify-between px-0.5">
          <p className="font-num text-xl font-extrabold text-slate-900">{money(total)}</p>
          <p className="text-[11px] text-slate-500">{t(`${bn(spentDays)} দিন খরচ`, `spent on ${spentDays} days`)}</p>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={t("দিনে দিনে খরচ", "Spending by day")}>
          {(lang === "en" ? WEEK_EN : WEEK_BN).map((d) => (
            <div key={d} className="pb-1 text-[10px] font-bold text-slate-400">
              {d}
            </div>
          ))}
          {cells.map((date, i) => {
            if (!date) return <div key={`e${i}`} />;
            const v = byDay.get(date) ?? 0;
            const s = step(v);
            const future = date > today;
            return (
              <button
                key={date}
                type="button"
                disabled={future}
                onClick={() => setPicked(date === picked ? null : date)}
                aria-pressed={picked === date}
                aria-label={`${dayLabel(date, lang)}: ${v ? money(v) : t("খরচ নেই", "nothing spent")}`}
                title={v ? money(v) : undefined}
                style={s >= 0 ? { background: STEPS[s] } : undefined}
                className={`flex aspect-square flex-col items-center justify-center rounded-lg text-[11px] font-bold transition disabled:opacity-40 ${
                  s < 0 ? "bg-slate-50 text-slate-500" : s >= 3 ? "text-white" : "text-slate-800"
                } ${picked === date ? "ring-2 ring-emerald-600 ring-offset-1" : ""} ${date === today ? "underline decoration-2 underline-offset-2" : ""}`}
              >
                {lang === "en" ? Number(date.slice(8)) : bn(Number(date.slice(8)))}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-slate-500">
          {t("কম", "Less")}
          {STEPS.map((c) => (
            <span key={c} className="h-3 w-3 rounded-sm" style={{ background: c }} aria-hidden="true" />
          ))}
          {t("বেশি", "More")}
          {max > 0 && <span className="ml-1">({t(`সবচেয়ে বেশি ${money(max)}`, `top ${money(max)}`)})</span>}
        </div>
      </div>

      {picked && (
        <div className="card-shadow rounded-3xl border border-slate-900/6 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-bold text-slate-800">{dayLabel(picked, lang)}</p>
            <p className="font-num text-sm font-bold text-slate-900">{money(byDay.get(picked) ?? 0)}</p>
          </div>
          {dayRows.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-500">{t("এই দিনে কোনো খরচ নেই", "Nothing spent this day")}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {dayRows.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                  <CatIcon name={catOf(r)} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-slate-800">{catalog.subName(catOf(r), r.sub, lang) ?? nameIn(catOf(r), lang)}</p>
                    {r.note && <p className="truncate text-[11px] text-slate-500">{r.note}</p>}
                  </div>
                  <span className="font-num shrink-0 text-[13px] font-bold text-slate-900">{money(r.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function CalendarClient(props: import("react").ComponentProps<typeof CalendarView>) {
  useRememberScreen("calendar", props);
  return <CalendarView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function CalendarRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="calendar" fallback={children} view={(props: import("react").ComponentProps<typeof CalendarView>) => <CalendarView {...props} />} />;
}
