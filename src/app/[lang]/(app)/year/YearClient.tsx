"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowLeft, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { ShowIncome, useIncomeHidden } from "@/components/PrivateIncome";
import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { bn, money, monthLabel, shortMonth } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { usePeriodSwipe } from "@/lib/use-period-swipe";
import { useLocalRange } from "@/lib/use-local-entries";
import { usePendingRows } from "@/components/use-pending-rows";

const W = 340;
const H = 170;
const PAD = { left: 40, right: 6, top: 10, bottom: 20 };

/** The earliest year the page shows (app/[lang]/(app)/year/page). */
const FIRST_YEAR = 2000;

/** Where a year lives; this year has the plain address, which the app keeps offline. */
const yearHref = (y: number, thisYear: number) => (y === thisYear ? "/year" : `/year?y=${y}`);

const compact = (n: number) => (n >= 100_000 ? `৳${(n / 100_000).toFixed(1)}L` : n >= 1000 ? `৳${Math.round(n / 1000)}k` : `৳${Math.round(n)}`);

/** The year in numbers: totals, month by month, and where the money went. */
function YearView({ year, thisYear, rows: serverRows }: { year: number; thisYear: number; rows: TxRow[] }) {
  // The year's entries, from the copy kept on the phone when it is as new (lib/use-local-entries).
  const kept = useLocalRange(`${year}-01-01`, `${year + 1}-01-01`, serverRows) ?? serverRows;
  // With what waits on this phone to be sent laid over (components/use-pending-rows).
  const { rows } = usePendingRows(kept, `${year}-01-01`, `${year + 1}-01-01`);
  const t = useT();
  const lang = useLang();
  const [hover, setHover] = useState<number | null>(null);
  // With "আয় গোপন" on, income and everything worked out from it (saved, the best month) stay
  // out of sight until asked for; spending is shown as always.
  const shut = useIncomeHidden();
  const priv = (n: number) => (shut ? "৳ •••••" : money(n));

  const months = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, "0")}`, income: 0, expense: 0 }));
  const cats = new Map<string, number>();
  for (const r of rows) {
    const m = months[Number(r.occurred_on.slice(5, 7)) - 1];
    if (!m) continue;
    m[r.kind] += r.amount;
    if (r.kind === "expense") cats.set(catOf(r), (cats.get(catOf(r)) ?? 0) + r.amount);
  }
  const income = months.reduce((a, m) => a + m.income, 0);
  const expense = months.reduce((a, m) => a + m.expense, 0);
  const saved = income - expense;
  const rate = income > 0 ? Math.round((saved / income) * 100) : null;
  const active = months.filter((m) => m.income || m.expense);
  const topCats = [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const best = active.length ? active.reduce((a, m) => (m.income - m.expense > a.income - a.expense ? m : a)) : null;
  const heaviest = active.length ? active.reduce((a, m) => (m.expense > a.expense ? m : a)) : null;

  // Hidden income mustn't set the chart's height either.
  const max = Math.max(1, ...months.map((m) => Math.max(shut ? 0 : m.income, m.expense)));
  const grid = [0, max / 2, max];
  const slot = (W - PAD.left - PAD.right) / 12;
  const bar = Math.max(3, slot / 2 - 3);
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const base = H - PAD.bottom;
  /** A bar with a 4px rounded top, square at the baseline. */
  const barPath = (x: number, v: number) => {
    const top = y(v);
    const r = Math.min(4, bar / 2, base - top);
    if (base - top < 0.5) return "";
    return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + bar - r}Q${x + bar},${top} ${x + bar},${top + r}V${base}Z`;
  };
  const h = hover === null ? null : months[hover];

  // Left for the year after (none after this one), right for the year before.
  const body = useRef<HTMLDivElement>(null);
  const swipe = usePeriodSwipe(body, (step) => {
    const next = year + step;
    return next > thisYear || next < FIRST_YEAR ? null : yearHref(next, thisYear);
  });

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3" {...swipe.bind}>
      <Link href="/dashboard" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("বিশ্লেষণ", "Analytics")}
      </Link>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">{t("বছরের হিসাব", "Year in review")}</h2>
        <div className="flex items-center gap-1">
          <Link href={yearHref(year - 1, thisYear)} replace scroll={false} onClick={swipe.arrow(-1)} aria-label={t("আগের বছর", "Previous year")} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="font-num min-w-12 text-center text-sm font-bold text-slate-700">{lang === "en" ? year : bn(year).replace(/,/g, "")}</span>
          {year < thisYear ? (
            <Link href={yearHref(year + 1, thisYear)} replace scroll={false} onClick={swipe.arrow(1)} aria-label={t("পরের বছর", "Next year")} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
              <ChevronRight className="h-4 w-4" />
            </Link>
          ) : (
            <span className="p-1.5 text-slate-200" aria-hidden="true">
              <ChevronRight className="h-4 w-4" />
            </span>
          )}
        </div>
      </div>

      <div ref={body} className="touch-pan-y space-y-3.5">
      {rows.length > 0 && (
        <Link href={`/review?y=${year}`} className="flex items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-3.5 py-3 text-xs font-bold text-violet-900">
          <Sparkles className="h-4.5 w-4.5 shrink-0 text-violet-600" aria-hidden="true" />
          <span className="flex-1">{t("বছরটা গল্পের মতো দেখুন, ছবি হিসেবে শেয়ারও করা যায়", "See the year as a story, and share it as a picture")}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-violet-400" />
        </Link>
      )}
      {rows.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/70 bg-white p-8 text-center text-sm text-slate-500">{t("এই বছরে কোনো হিসাব নেই", "Nothing recorded this year")}</div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: t("মোট আয়", "Income"), value: priv(income) },
              { label: t("মোট ব্যয়", "Spent"), value: money(expense) },
              { label: t("জমেছে", "Saved"), value: priv(saved) },
            ].map((s) => (
              <div key={s.label} className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-500">{s.label}</p>
                <p className="font-num mt-0.5 text-sm font-extrabold text-slate-900">{s.value}</p>
              </div>
            ))}
          </div>
          {shut && (
            <p className="flex items-center justify-between gap-2 px-1 text-xs text-slate-600">
              {t("আয় লুকানো আছে।", "Income is hidden.")}
              <ShowIncome />
            </p>
          )}
          {rate !== null && !shut && (
            <p className="px-1 text-xs text-slate-600">
              {rate >= 0
                ? t(`আয়ের ${bn(rate)}% জমেছে।`, `You saved ${rate}% of what came in.`)
                : t(`আয়ের চেয়ে ${money(-saved)} বেশি খরচ হয়েছে।`, `You spent ${money(-saved)} more than came in.`)}
            </p>
          )}

          <div className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-bold text-slate-800">{h ? monthLabel(h.month, lang) : t("মাসে মাসে", "Month by month")}</p>
              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--viz-1)" }} aria-hidden="true" />
                  {t("আয়", "Income")}
                  {h && <b className="font-num text-slate-900">{priv(h.income)}</b>}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--viz-2)" }} aria-hidden="true" />
                  {t("ব্যয়", "Spent")}
                  {h && <b className="font-num text-slate-900">{money(h.expense)}</b>}
                </span>
              </div>
            </div>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="mt-2 w-full select-none"
              role="img"
              aria-label={t("প্রতি মাসের আয় আর ব্যয়ের বার চার্ট; নিচে সারণিতে সংখ্যা আছে", "Bar chart of income and spending each month; the numbers are in the table below")}
              onPointerLeave={() => setHover(null)}
            >
              {grid.map((v) => (
                <g key={v}>
                  <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="currentColor" className="text-slate-100" />
                  <text x={PAD.left - 5} y={y(v) + 3} textAnchor="end" className="fill-slate-400 text-[9px]">
                    {compact(v)}
                  </text>
                </g>
              ))}
              {months.map((m, i) => {
                const x0 = PAD.left + i * slot + (slot - bar * 2 - 2) / 2;
                return (
                  <g key={m.month} opacity={hover === null || hover === i ? 1 : 0.45}>
                    {!shut && <path d={barPath(x0, m.income)} fill="var(--viz-1)" />}
                    <path d={barPath(x0 + bar + 2, m.expense)} fill="var(--viz-2)" />
                    <text x={PAD.left + i * slot + slot / 2} y={H - 6} textAnchor="middle" className="fill-slate-400 text-[8px]">
                      {shortMonth(m.month, lang).split(" ")[0]}
                    </text>
                    <rect
                      x={PAD.left + i * slot}
                      y={0}
                      width={slot}
                      height={H}
                      fill="transparent"
                      onPointerEnter={() => setHover(i)}
                      onPointerDown={() => setHover(i)}
                    />
                  </g>
                );
              })}
            </svg>
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-semibold text-slate-500">{t("সারণিতে দেখুন", "Show as a table")}</summary>
              <table className="mt-2 w-full">
                <thead>
                  <tr className="text-[10px] text-slate-400">
                    <th className="py-1 text-left font-semibold">{t("মাস", "Month")}</th>
                    <th className="py-1 text-right font-semibold">{t("আয়", "Income")}</th>
                    <th className="py-1 text-right font-semibold">{t("ব্যয়", "Spent")}</th>
                    <th className="py-1 text-right font-semibold">{t("জমা", "Saved")}</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month} className="border-t border-slate-100">
                      <td className="py-1 text-slate-500">{shortMonth(m.month, lang)}</td>
                      <td className="font-num py-1 text-right text-slate-800">{priv(m.income)}</td>
                      <td className="font-num py-1 text-right text-slate-800">{money(m.expense)}</td>
                      <td className="font-num py-1 text-right font-bold text-slate-900">{priv(m.income - m.expense)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>

          {(best || heaviest) && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              {best && !shut && (
                <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-3">
                  <p className="text-slate-500">{t("সবচেয়ে বেশি জমেছে", "Best month")}</p>
                  <p className="mt-0.5 font-bold text-slate-900">{monthLabel(best.month, lang)}</p>
                  <p className="font-num text-[11px] text-slate-600">{money(best.income - best.expense)}</p>
                </div>
              )}
              {heaviest && (
                <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-3">
                  <p className="text-slate-500">{t("সবচেয়ে বেশি খরচ", "Biggest spending")}</p>
                  <p className="mt-0.5 font-bold text-slate-900">{monthLabel(heaviest.month, lang)}</p>
                  <p className="font-num text-[11px] text-slate-600">{money(heaviest.expense)}</p>
                </div>
              )}
            </div>
          )}

          {topCats.length > 0 && (
            <div className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
              <p className="mb-3 text-sm font-bold text-slate-800">{t("কোন খাতে সবচেয়ে বেশি", "Where most of it went")}</p>
              <ul className="space-y-2.5">
                {topCats.map(([name, v]) => (
                  <li key={name}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-bold text-slate-700">{nameIn(name, lang)}</span>
                      <span className="font-num text-slate-900">
                        {money(v)} <span className="text-slate-400">· {lang === "en" ? Math.round((v / expense) * 100) : bn(Math.round((v / expense) * 100))}%</span>
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full" style={{ width: `${(v / topCats[0][1]) * 100}%`, background: "var(--viz-1)" }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      </div>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function YearClient(props: import("react").ComponentProps<typeof YearView>) {
  useRememberScreen("year", props);
  return <YearView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function YearRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="year" fallback={children} view={(props: import("react").ComponentProps<typeof YearView>) => <YearView {...props} />} />;
}
