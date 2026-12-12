"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLang, useT } from "@/components/LangProvider";
import { bn, monthEnd, monthLabel, shiftMonth, shortDate } from "@/lib/format";

/** "১৩ ডিসে", "১ – ৩১ ডিসে" or "২৮ নভে – ৫ ডিসে". */
export function rangeText(lo: string, hi: string, lang: "bn" | "en") {
  if (lo === hi) return shortDate(lo, lang);
  if (lo.slice(0, 7) === hi.slice(0, 7)) return `${bn(Number(lo.slice(8, 10)), lang)} – ${shortDate(hi, lang)}`;
  return `${shortDate(lo, lang)} – ${shortDate(hi, lang)}`;
}

/**
 * A month calendar for picking a period: the first tap picks the start, the second the end
 * (either order), and the days between are tinted. Days after today cannot be picked.
 * The parent keeps the state, so its own shortcuts (আজ, ৭ দিন…) can move the calendar too.
 */
export default function RangeCalendar({
  from,
  to,
  today,
  view,
  onView,
  picking,
  onChange,
}: {
  from: string;
  to: string;
  today: string;
  /** Month shown, YYYY-MM. */
  view: string;
  onView: (month: string) => void;
  /** True after the first tap, until the end day is tapped. */
  picking: boolean;
  onChange: (from: string, to: string, picking: boolean) => void;
}) {
  const t = useT();
  const lang = useLang();
  const [lo, hi] = from <= to ? [from, to] : [to, from];
  const thisMonth = today.slice(0, 7);

  function tap(day: string) {
    if (!picking) onChange(day, day, true);
    else if (day < lo) onChange(day, lo, false);
    else onChange(lo, day, false);
  }

  const dayCount = Math.round((Date.parse(`${hi}T12:00:00Z`) - Date.parse(`${lo}T12:00:00Z`)) / 86_400_000) + 1;
  const blanks = new Date(`${view}-01T12:00:00Z`).getUTCDay();
  const monthDays = Number(monthEnd(view).slice(8, 10));
  const weekdays = lang === "en" ? ["S", "M", "T", "W", "T", "F", "S"] : ["র", "সো", "ম", "বু", "বৃ", "শু", "শ"];
  const prevView = shiftMonth(view, -1);
  const nextView = shiftMonth(view, 1);
  const navBtn =
    "flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition hover:text-emerald-700 disabled:opacity-40 disabled:hover:text-slate-600";

  return (
    <>
      <div className="rounded-2xl border border-slate-200 p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onView(prevView)}
            aria-label={t(`আগের মাস: ${monthLabel(prevView)}`, `Previous month: ${monthLabel(prevView, "en")}`)}
            className={navBtn}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="text-sm font-bold text-slate-900" aria-live="polite">
            {monthLabel(view, lang)}
          </span>
          <button
            type="button"
            onClick={() => onView(nextView)}
            disabled={nextView > thisMonth}
            aria-label={t(`পরের মাস: ${monthLabel(nextView)}`, `Next month: ${monthLabel(nextView, "en")}`)}
            className={navBtn}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-y-0.5 text-center" role="group" aria-label={t("তারিখ বাছুন: প্রথমে শুরু, তারপর শেষ", "Pick dates: the start, then the end")}>
          {weekdays.map((w, i) => (
            <span key={i} className="py-1 text-[11px] font-bold text-slate-400" aria-hidden="true">
              {w}
            </span>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: monthDays }, (_, i) => {
            const day = `${view}-${String(i + 1).padStart(2, "0")}`;
            const isEnd = day === lo || day === hi;
            const inside = day > lo && day < hi;
            const future = day > today;
            return (
              <button
                key={day}
                type="button"
                disabled={future}
                aria-pressed={isEnd || inside}
                aria-label={shortDate(day, lang)}
                onClick={() => tap(day)}
                className={`font-num h-9 text-[13px] font-semibold transition ${
                  isEnd
                    ? "rounded-xl bg-emerald-700 text-white"
                    : inside
                      ? "bg-emerald-50 text-emerald-700"
                      : future
                        ? "text-slate-300"
                        : `rounded-xl text-slate-800 hover:bg-slate-100 ${day === today ? "ring-[1.5px] ring-inset ring-emerald-600" : ""}`
                }`}
              >
                {bn(i + 1, lang)}
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-2 flex items-center justify-between text-xs text-slate-500" aria-live="polite">
        <span>{picking ? t("এবার শেষের দিনে চাপুন", "Now tap the last day") : t("বাছা হয়েছে", "Picked")}</span>
        <span className="font-num font-bold text-slate-900">
          {rangeText(lo, hi, lang)} · {t(`${bn(dayCount)} দিন`, `${dayCount} ${dayCount === 1 ? "day" : "days"}`)}
        </span>
      </p>
    </>
  );
}
