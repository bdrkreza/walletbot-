"use client";

import { ArrowLeft, CalendarDays, Info, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { bn, money, shortDate } from "@/lib/format";
import { HABIT_PERIODS, habits, lift, MIN_DAYS, WEEKEND, type HabitPeriod, type HabitSpend, type Habits, type MonthPart } from "@/lib/habits";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

interface Props {
  /** The last year's expenses: day, amount and category. */
  spends: HabitSpend[];
  today: string;
}

type T = ReturnType<typeof useT>;

const dayName = (day: number, t: T) =>
  [
    t("রবিবার", "Sunday"),
    t("সোমবার", "Monday"),
    t("মঙ্গলবার", "Tuesday"),
    t("বুধবার", "Wednesday"),
    t("বৃহস্পতিবার", "Thursday"),
    t("শুক্রবার", "Friday"),
    t("শনিবার", "Saturday"),
  ][day];

const dayShort = (day: number, t: T) =>
  [t("রবি", "Sun"), t("সোম", "Mon"), t("মঙ্গল", "Tue"), t("বুধ", "Wed"), t("বৃহঃ", "Thu"), t("শুক্র", "Fri"), t("শনি", "Sat")][day];

const partName = (part: MonthPart, t: T) =>
  ({ start: t("মাসের শুরু (১–১০)", "Start (1–10)"), middle: t("মাঝামাঝি (১১–২০)", "Middle (11–20)"), end: t("মাসের শেষ (২১–)", "End (21–)") })[part];

const partWord = (part: MonthPart, t: T) => ({ start: t("মাসের শুরুতে", "early in the month"), middle: t("মাসের মাঝামাঝি", "mid-month"), end: t("মাসের শেষে", "late in the month") })[part];

/** "৩০% বেশি" / "30% more", or less. */
function moreLess(pct: number, t: T, lang: "bn" | "en") {
  return pct >= 0 ? t(`${bn(pct, lang)}% বেশি`, `${pct}% more`) : t(`${bn(-pct, lang)}% কম`, `${-pct}% less`);
}

/** The few plain sentences at the top: what stands out. */
function storyLines(h: Habits, t: T, lang: "bn" | "en"): string[] {
  const lines: string[] = [];
  if (h.heaviest !== null) {
    const top = h.week.find((w) => w.day === h.heaviest)!;
    const pct = lift(top.avg, h.daily);
    if (pct >= 10) {
      lines.push(
        t(
          `${dayName(top.day, t)} সবচেয়ে বেশি খরচ হয়: দিনে গড়ে ${money(top.avg)}, সাধারণ দিনের চেয়ে ${bn(pct, lang)}% বেশি।`,
          `${dayName(top.day, t)} is the dearest day: ${money(top.avg)} on average, ${pct}% more than a usual day.`,
        ),
      );
    }
  }
  if (h.lightest !== null && h.lightest !== h.heaviest) {
    const low = h.week.find((w) => w.day === h.lightest)!;
    lines.push(t(`সবচেয়ে কম ${dayName(low.day, t)}: দিনে গড়ে ${money(low.avg)}।`, `The lightest is ${dayName(low.day, t)}: ${money(low.avg)} on average.`));
  }
  const weekendPct = lift(h.weekend, h.workdays);
  if (Math.abs(weekendPct) >= 15) {
    lines.push(
      t(
        `ছুটির দিনে (শুক্র-শনি) খরচ অন্য দিনের চেয়ে ${moreLess(weekendPct, t, lang)}।`,
        `At the weekend (Fri–Sat) you spend ${moreLess(weekendPct, t, lang)} than on other days.`,
      ),
    );
  }
  const [start, , end] = h.parts;
  const partPct = lift(start.avg, end.avg);
  if (partPct >= 20) {
    lines.push(
      t(
        `মাসের শুরুতে খরচ মাসের শেষের চেয়ে ${bn(partPct, lang)}% বেশি: বেতন আসার পরের দিনগুলোয় হাত খোলা থাকে।`,
        `Early in the month you spend ${partPct}% more than at its end: money flows in the days after payday.`,
      ),
    );
  } else if (partPct <= -20) {
    lines.push(
      t(
        `মাসের শেষে খরচ শুরুর চেয়ে ${bn(-partPct, lang)}% বেশি।`,
        `Late in the month you spend ${-partPct}% more than at its start.`,
      ),
    );
  }
  for (const n of h.notes.slice(0, 2)) {
    const pct = Math.round(n.share * 100);
    lines.push(
      n.kind === "weekday"
        ? t(
            `${nameIn(n.category, lang)}-এর খরচের ${bn(pct, lang)}% ${dayName(n.day, t)}।`,
            `${pct}% of ${nameIn(n.category, lang)} is spent on ${dayName(n.day, t)}s.`,
          )
        : t(
            `${nameIn(n.category, lang)}-এর খরচের ${bn(pct, lang)}% ${partWord(n.part, t)}।`,
            `${pct}% of ${nameIn(n.category, lang)} is spent ${partWord(n.part, t)}.`,
          ),
    );
  }
  if (lines.length === 0) lines.push(t("খরচ সপ্তাহ আর মাস জুড়ে মোটামুটি সমান: আলাদা করে চোখে পড়ার মতো কিছু নেই।", "Spending is fairly even across the week and the month: nothing stands out."));
  return lines;
}

/** On which days and in which part of the month the money goes. */
function HabitsView({ spends, today }: Props) {
  const t = useT();
  const lang = useLang();
  const [period, setPeriod] = useState<HabitPeriod>(180);
  const [withBig, setWithBig] = useState(false);
  const h = useMemo(() => habits(spends, today, period, withBig), [spends, today, period, withBig]);

  const LABEL: Record<HabitPeriod, string> = { 90: t("৩ মাস", "3 months"), 180: t("৬ মাস", "6 months"), 365: t("এক বছর", "A year") };
  const weekMax = Math.max(1, ...h.week.map((w) => w.avg));
  const partMax = Math.max(1, ...h.parts.map((p) => p.avg));
  const domMax = Math.max(1, ...h.dom.map((d) => d ?? 0));
  const lines = h.enough ? storyLines(h, t, lang) : [];

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("খরচের অভ্যাস", "Spending habits")}</h2>
        <p className="text-xs text-slate-500">{t("সপ্তাহের কোন দিনে, মাসের কোন সময়ে টাকা বেশি যায়", "Which days of the week and which part of the month the money goes")}</p>
      </div>

      <div role="radiogroup" aria-label={t("সময়", "Period")} className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
        {HABIT_PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={period === p}
            tabIndex={period === p ? 0 : -1}
            onClick={() => setPeriod(p)}
            className={`min-h-11 rounded-xl px-1 text-xs ${period === p ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
          >
            {LABEL[p]}
          </button>
        ))}
      </div>

      {!h.enough ? (
        <div className={`${CARD} p-6 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
            <CalendarDays className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-900">{t("অভ্যাস বোঝার মতো হিসাব এখনও কম", "Not enough written yet to see habits")}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              `অন্তত ${bn(MIN_DAYS, lang)} দিনের খরচ লেখা থাকলে এখানে দেখাবে কোন দিনে আর মাসের কোন সময়ে বেশি খরচ হয়।`,
              `Once at least ${MIN_DAYS} days of spending are written down, this shows which days and which part of the month cost the most.`,
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-3xl border border-sky-200 bg-sky-50 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-sky-800">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t("যা চোখে পড়ে", "What stands out")}
            </p>
            <ul className="mt-2 space-y-1.5">
              {lines.map((line) => (
                <li key={line} className="flex gap-2 text-sm leading-relaxed text-slate-800">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-slate-600">
              {t(
                `${shortDate(h.from, lang)} থেকে ${shortDate(h.to, lang)}, ${bn(h.days, lang)} দিন · দিনে গড়ে ${money(h.daily)}`,
                `${shortDate(h.from, lang)} to ${shortDate(h.to, lang)}, ${h.days} days · ${money(h.daily)} a day on average`,
              )}
            </p>
          </div>

          <section>
            <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("সপ্তাহের দিন ধরে, দিনে গড়ে", "By weekday, average a day")}</h3>
            <div className={`${CARD} p-4`}>
              <div className="flex h-36 items-end justify-between gap-1.5" role="list">
                {h.week.map((w) => {
                  const top = w.day === h.heaviest;
                  const weekend = WEEKEND.includes(w.day);
                  return (
                    <div key={w.day} role="listitem" aria-label={`${dayName(w.day, t)}: ${money(w.avg)}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <span className={`font-num text-[10px] ${top ? "font-bold text-sky-700" : "text-slate-500"}`}>{w.avg >= 1000 ? `${Math.round(w.avg / 100) / 10}k` : w.avg}</span>
                      <span
                        className={`w-full rounded-t-lg ${top ? "bg-sky-500" : weekend ? "bg-sky-300" : "bg-slate-200"}`}
                        style={{ height: `${Math.max(3, Math.round((w.avg / weekMax) * 100))}%` }}
                        aria-hidden="true"
                      />
                      <span className={`text-[11px] ${top ? "font-bold text-slate-900" : "text-slate-600"}`}>{dayShort(w.day, t)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <p className="text-slate-500">{t("ছুটির দিন (শুক্র-শনি)", "Weekend (Fri–Sat)")}</p>
                  <p className="font-num mt-0.5 font-bold text-slate-900">{money(h.weekend)}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t("অন্য দিন", "Other days")}</p>
                  <p className="font-num mt-0.5 font-bold text-slate-900">{money(h.workdays)}</p>
                </div>
              </div>
            </div>
          </section>

          <section>
            <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("মাসের কোন সময়ে", "By part of the month")}</h3>
            <div className={`${CARD} space-y-3 p-4`}>
              {h.parts.map((p) => (
                <div key={p.part}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-slate-600">{partName(p.part, t)}</span>
                    <span className="font-num font-bold text-slate-900">
                      {money(p.avg)}
                      <span className="font-normal text-slate-500">{t("/দিন", "/day")}</span>
                    </span>
                  </div>
                  <span className="mt-1 block h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                    <span className="block h-full rounded-full bg-teal-500" style={{ width: `${Math.max(2, Math.round((p.avg / partMax) * 100))}%` }} />
                  </span>
                </div>
              ))}
              <div className="border-t border-slate-100 pt-3">
                <p className="text-[11px] text-slate-500">{t("মাসের প্রতিটা তারিখ", "Each day of the month")}</p>
                <div className="mt-1.5 flex h-16 items-end gap-px" aria-hidden="true">
                  {h.dom.map((d, i) => (
                    <span key={i} className="flex-1 rounded-t-sm bg-teal-300" style={{ height: d === null ? 0 : `${Math.max(3, Math.round((d / domMax) * 100))}%` }} />
                  ))}
                </div>
                <div className="font-num mt-1 flex justify-between text-[10px] text-slate-500" aria-hidden="true">
                  <span>{bn(1, lang)}</span>
                  <span>{bn(10, lang)}</span>
                  <span>{bn(20, lang)}</span>
                  <span>{bn(31, lang)}</span>
                </div>
              </div>
            </div>
          </section>

          {h.notes.length > 0 && (
            <section>
              <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("খাত ধরে অভ্যাস", "Habits by category")}</h3>
              <div className={`${CARD} divide-y divide-slate-100`}>
                {h.notes.map((n) => (
                  <div key={n.category} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-slate-900">{nameIn(n.category, lang)}</span>
                      <span className="block text-[11px] text-slate-500">{n.kind === "weekday" ? dayName(n.day, t) : partWord(n.part, t)}</span>
                    </span>
                    <span className="font-num shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700">{bn(Math.round(n.share * 100), lang)}%</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {h.big.count > 0 && (
        <button
          type="button"
          role="switch"
          aria-checked={withBig}
          onClick={() => setWithBig((v) => !v)}
          className="flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-3 text-left transition hover:bg-slate-100"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-slate-900">{t("বড় কেনাকাটাও ধরুন", "Count big one-off buys")}</span>
            <span className="block text-[11px] text-slate-500">
              {t(`${bn(h.big.count, lang)}টি বড় খরচ, মোট ${money(h.big.sum)}`, `${h.big.count} big ${h.big.count === 1 ? "expense" : "expenses"}, ${money(h.big.sum)} in all`)}
              {withBig ? "" : t(": এখন বাদ আছে", ": left out now")}
            </span>
          </span>
          <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${withBig ? "bg-emerald-600" : "bg-slate-300"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${withBig ? "left-5.5" : "left-0.5"}`} />
          </span>
        </button>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "সব হিসাব দিনে গড়ে: যেমন সব শুক্রবারের খরচ ভাগ শুক্রবারের সংখ্যা, তাই কোনো দিন বেশিবার পড়লেও তুলনা ঠিক থাকে। আজকের দিন বাদ, কারণ এখনও শেষ হয়নি। একবারের বড় কেনাকাটা (সাধারণ খরচের ৮ গুণ, অন্তত ৳২,০০০) বাদ রাখা হয়, যাতে একটা ফ্রিজ কেনা দিন পুরো ছবিটা না বদলায়।",
          "Every figure is an average a day: all Fridays' spending over the number of Fridays, so a day that came round more often still compares fairly. Today is left out, as it isn't over. One-off big buys (8 times a usual entry, at least ৳2,000) are left out, so the day a fridge was bought doesn't change the picture.",
        )}
      </p>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function HabitsClient(props: Props) {
  useRememberScreen("habits", props);
  return <HabitsView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function HabitsRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="habits" fallback={children} view={(props: Props) => <HabitsView {...props} />} />;
}
