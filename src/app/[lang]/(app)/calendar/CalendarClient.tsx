"use client";

import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type MouseEvent, type RefObject, type TouchEvent } from "react";
import { useCatalog } from "@/components/CatalogProvider";
import CatIcon from "@/components/CatIcon";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { bn, currentMonth, dayLabel, money, monthLabel, shiftMonth } from "@/lib/format";
import type { TxRow } from "@/lib/queries";

/** Bangladesh's week starts on Saturday. */
const WEEK_BN = ["শনি", "রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র"];
const WEEK_EN = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

/** Five steps of the blue ramp (globals.css), light for little and dark for a lot. */
const STEPS = ["var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)", "var(--heat-5)"];

/**
 * The side the next calendar slides in from (1: the right, for the month after; -1: the left),
 * set by a swipe or an arrow just before the month changes. Read once by the new month's
 * calendar as it appears (the page gives each month its own, by key).
 */
let enterFrom = 0;

const EASE = "cubic-bezier(0.2, 0, 0, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where a month's calendar lives; this month has the plain address, which the app keeps offline. */
function monthHref(month: string) {
  return month === currentMonth() ? "/calendar" : `/calendar?m=${month}`;
}

/**
 * Swipe sideways to turn the month, as Android's calendars do: the card follows the finger, and
 * past a quarter of its width (or on a quick flick) it slides away and the next month slides in
 * from the other side. Left is the month after (none after this month: it only gives a little);
 * right is the month before. Months replace each other in history, so back still leaves the
 * calendar in one step. The arrows stay for those who can't swipe.
 */
function useMonthSwipe(card: RefObject<HTMLDivElement | null>, month: string, canNext: boolean) {
  const router = useRouter();
  const drag = useRef<{ x: number; y: number; t: number; dx: number; side: boolean | null } | null>(null);
  const swiped = useRef(false);

  useLayoutEffect(() => {
    const from = enterFrom;
    enterFrom = 0;
    if (!from || !card.current || still()) return;
    card.current.animate([{ transform: `translateX(${from * 35}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 240, easing: EASE });
  }, [card]);

  function onTouchStart(e: TouchEvent) {
    swiped.current = false;
    if (e.touches.length !== 1) return void (drag.current = null);
    const p = e.touches[0];
    drag.current = { x: p.clientX, y: p.clientY, t: e.timeStamp, dx: 0, side: null };
  }

  function onTouchMove(e: TouchEvent) {
    const d = drag.current;
    const el = card.current;
    if (!d || !el) return;
    const p = e.touches[0];
    const dx = p.clientX - d.x;
    if (d.side === null) {
      if (Math.abs(dx) < 8 && Math.abs(p.clientY - d.y) < 8) return;
      d.side = Math.abs(dx) > Math.abs(p.clientY - d.y);
      if (!d.side) return;
    }
    if (!d.side) return;
    swiped.current = true;
    // No month after this one: the card only gives a little, then holds.
    d.dx = dx < 0 && !canNext ? dx * 0.25 : dx;
    el.style.transition = "none";
    el.style.transform = `translateX(${d.dx}px)`;
    el.style.opacity = String(1 - Math.min(0.4, Math.abs(d.dx) / el.offsetWidth));
  }

  function onTouchEnd(e: TouchEvent) {
    const d = drag.current;
    const el = card.current;
    drag.current = null;
    if (!d?.side || !el) return;
    const speed = d.dx / Math.max(1, e.timeStamp - d.t);
    const step = d.dx < 0 ? 1 : -1;
    const far = Math.abs(d.dx) > el.offsetWidth / 4 || (Math.abs(d.dx) > 30 && Math.abs(speed) > 0.4);
    if (!far || (step === 1 && !canNext)) {
      el.style.transition = `transform 200ms ${EASE}, opacity 200ms ${EASE}`;
      el.style.transform = "";
      el.style.opacity = "";
      return;
    }
    turn(step, d.dx);
  }

  /** Slides this month away and asks for the next; it slides in once it has arrived. */
  function turn(step: 1 | -1, from = 0) {
    const el = card.current;
    enterFrom = step;
    if (el && !still()) {
      el.style.transition = "";
      el.style.transform = "";
      el.style.opacity = "";
      const out = el.animate(
        [{ transform: `translateX(${from}px)`, opacity: 1 - Math.min(0.4, Math.abs(from) / el.offsetWidth) }, { transform: `translateX(${-step * 35}%)`, opacity: 0 }],
        { duration: 180, easing: EASE, fill: "forwards" },
      );
      // No answer (offline, say): this month comes back rather than leaving an empty space.
      setTimeout(() => {
        if (el.isConnected) {
          out.cancel();
          enterFrom = 0;
        }
      }, 4000);
    }
    router.replace(monthHref(shiftMonth(month, step)), { scroll: false });
  }

  return {
    turn,
    bind: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
      // A swipe that started on a day doesn't pick it as well.
      onClickCapture: (e: MouseEvent) => {
        if (swiped.current) {
          e.preventDefault();
          e.stopPropagation();
          swiped.current = false;
        }
      },
    },
  };
}

export default function CalendarClient({ month, rows, today }: { month: string; rows: TxRow[]; today: string }) {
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
  const swipe = useMonthSwipe(card, month, !isNow);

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
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              swipe.turn(-1);
            }}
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
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                swipe.turn(1);
              }}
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
