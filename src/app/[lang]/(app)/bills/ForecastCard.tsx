"use client";

import { LockKeyhole, TrendingDown } from "lucide-react";
import Link from "next/link";
import { ShowIncome, useIncomeHidden } from "@/components/PrivateIncome";
import { bn, money, monthEnd, shortDate } from "@/lib/format";
import type { Forecast } from "@/lib/forecast";
import { tFor, type Lang } from "@/lib/i18n";

const W = 300;
const H = 72;

/** The balance day by day as a line, with the zero line when it gets that low. */
function Line({ f, t }: { f: Forecast; t: ReturnType<typeof tFor> }) {
  const values = [f.start, ...f.days.map((d) => d.balance)];
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const x = (i: number) => (i / Math.max(1, values.length - 1)) * (W - 8) + 4;
  const y = (v: number) => 6 + (1 - (v - min) / span) * (H - 12);
  const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const lowAt = f.days.findIndex((d) => d.date === f.low.date) + 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label={t("মাস শেষ পর্যন্ত প্রতিদিন কত থাকবে, তার রেখা", "A line of what is left each day to the month's end")}>
      {min < 0 && <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="currentColor" strokeDasharray="3 3" className="text-rose-300" />}
      <path d={path} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className={f.final < 0 ? "text-rose-500" : "text-emerald-500"} />
      {lowAt > 0 && f.low.balance < f.start && <circle cx={x(lowAt)} cy={y(f.low.balance)} r={3.5} className={f.low.balance < 0 ? "fill-rose-500" : "fill-amber-500"} />}
    </svg>
  );
}

/**
 * What will be left at the month's end (lib/forecast): the figure, a line of the days to it, and a
 * warning when it runs short before then. Behind "আয় গোপন", since it is worked out from income.
 */
export default function ForecastCard({ f, tracked, lang }: { f: Forecast; tracked: boolean; lang: Lang }) {
  const t = tFor(lang);
  const shut = useIncomeHidden();
  const sameMonth = f.end === monthEnd(f.days[0]?.date.slice(0, 7) ?? f.end.slice(0, 7));
  const title = sameMonth ? t("মাস শেষে কত থাকবে", "Left at the month's end") : t(`${shortDate(f.end, lang)} পর্যন্ত কত থাকবে`, `Left by ${shortDate(f.end, lang)}`);

  if (shut) {
    return (
      <div className="card-shadow flex items-center gap-3 rounded-3xl border border-slate-900/6 bg-white p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600" aria-hidden="true">
          <LockKeyhole className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">{title}</p>
          <p className="text-xs text-slate-600">{t("আয় লুকানো আছে", "Income is hidden")}</p>
        </div>
        <ShowIncome />
      </div>
    );
  }

  const coming = f.items.reduce((a, i) => (i.amount > 0 ? a + i.amount : a), 0);
  const going = f.items.reduce((a, i) => (i.amount < 0 ? a - i.amount : a), 0);
  const left = f.days.length;

  return (
    <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4" aria-label={title}>
      <p className="text-xs font-bold text-slate-600">{title}</p>
      <p className={`font-num mt-0.5 text-2xl font-extrabold ${f.final < 0 ? "text-rose-700" : "text-emerald-700"}`}>
        {t("আনুমানিক ", "About ")}
        {money(f.final)}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-600">
        {tracked
          ? t(`এখন ওয়ালেটে ${money(f.start)}`, `${money(f.start)} in the wallets now`)
          : t(`এ মাসের আয় থেকে খরচ বাদে এখন ${money(f.start)}`, `${money(f.start)} left of this month's income now`)}
      </p>

      <Line f={f} t={t} />

      {f.short ? (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-800">
          <TrendingDown className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
          {t(
            `${shortDate(f.short, lang)} নাগাদ টাকা কম পড়তে পারে, সবচেয়ে কম ${money(f.low.balance)} (${shortDate(f.low.date, lang)})।`,
            `Money may run short by ${shortDate(f.short, lang)}, lowest ${money(f.low.balance)} (${shortDate(f.low.date, lang)}).`,
          )}
        </p>
      ) : null}

      <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-xl bg-slate-50 p-2">
          <dt className="text-slate-600">{t(`সাধারণ খরচ · ${bn(left, lang)} দিন`, `Usual spending · ${left} days`)}</dt>
          <dd className="font-num mt-0.5 font-bold text-slate-900">−{money(f.daily * left)}</dd>
        </div>
        <div className="rounded-xl bg-slate-50 p-2">
          <dt className="text-slate-600">{t("বিল, কিস্তি, ধার", "Bills and dues")}</dt>
          <dd className="font-num mt-0.5 font-bold text-slate-900">−{money(going)}</dd>
        </div>
        <div className="rounded-xl bg-slate-50 p-2">
          <dt className="text-slate-600">{t("আসবে", "Coming in")}</dt>
          <dd className="font-num mt-0.5 font-bold text-emerald-700">+{money(coming)}</dd>
        </div>
      </dl>

      <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
        {t(
          `দিনে সাধারণত ${money(f.daily)} খরচ ধরা হয়েছে: গত ৬০ দিনের গড়, সবচেয়ে বড় খরচের দিনগুলো বাদে।`,
          `A usual day is taken as ${money(f.daily)}: the last 60 days' average, the heaviest days left out.`,
        )}
        {f.expected > 0 && t(` পাওনা ${money(f.expected)} এলে আরও বাড়বে।`, ` ${money(f.expected)} owed to you would add to it.`)}
        {!tracked && (
          <>
            {" "}
            <Link href="/balance" className="font-semibold text-emerald-700 underline-offset-2 hover:underline">
              {t("আসল ব্যালেন্স দিলে আরও ঠিক হবে", "Set your real balances for a truer figure")}
            </Link>
          </>
        )}
      </p>
    </section>
  );
}
