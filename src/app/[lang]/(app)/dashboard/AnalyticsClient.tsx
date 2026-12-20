"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { BarChart3, CalendarDays, ChevronRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import RangeCalendar from "@/components/RangeCalendar";
import { useLang, useT } from "@/components/LangProvider";
import { IncomeLocked, useIncomeHidden } from "@/components/PrivateIncome";
import { Sheet } from "@/components/Sheet";
import { nameIn } from "@/lib/categories";
import { bn, money, monthLabel, shortDate } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { summarizeRows, type CatSummary } from "@/lib/dashboard-summary";
import { useLocalRange } from "@/lib/use-local-entries";
import { usePendingRows } from "@/components/use-pending-rows";
import type { TxRow } from "@/lib/queries";
import { summarizePeriod } from "./actions";

export type { CatSummary };

export interface Preset {
  id: "today" | "week" | "month" | "last";
  href: string;
  start: string;
  end: string;
}

export interface AnalyticsData {
  /** The range shown, YYYY-MM-DD, both ends included. */
  start: string;
  end: string;
  days: number;
  today: string;
  presets: Preset[];
  expense: CatSummary[];
  income: CatSummary[];
}

type Kind = "expense" | "income";

/** No rows, the same array every time. */
const NONE: TxRow[] = [];

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const card = "card-shadow rounded-3xl border border-slate-900/6 bg-white p-4";

/** "১ – ৯ ডিসে", with the year when it is not this year. */
function rangeLabel(start: string, end: string, today: string, lang: Lang) {
  // The year in the page's digits too, without the thousands comma bn() would put in it.
  const year = (d: string) => (d.slice(0, 4) === today.slice(0, 4) ? "" : ` ${bn(Number(d.slice(0, 4)), lang).replace(/,/g, "")}`);
  if (start === end) return `${shortDate(start, lang)}${year(start)}`;
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const from = sameMonth ? bn(Number(start.slice(8, 10)), lang) : `${shortDate(start, lang)}${start.slice(0, 4) === end.slice(0, 4) ? "" : year(start)}`;
  return `${from} – ${shortDate(end, lang)}${year(end)}`;
}

function AnalyticsView({ data }: { data: AnalyticsData }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("expense");
  const [openName, setOpenName] = useState<string | null>(null);
  const active = data.presets.find((p) => p.start === data.start && p.end === data.end)?.id ?? null;
  const [customOpen, setCustomOpen] = useState(active === null);
  // With "আয় গোপন" on, the income side stays shut until it is asked for.
  const incomeShut = useIncomeHidden();

  // The figures worked out again from the copy kept on the phone, when it is as new as the
  // server's (lib/use-local-entries): the range itself and the same number of days before it.
  const catalog = useCatalog();
  const prevStart = addDays(data.start, -data.days);
  const cur = useLocalRange(data.start, addDays(data.end, 1), data);
  const prev = useLocalRange(prevStart, data.start, data);
  // With what waits on this phone to be sent laid over (components/use-pending-rows); only on
  // the phone's own copy, as the server's figures come already summed.
  const curRows = usePendingRows(cur ?? NONE, data.start, addDays(data.end, 1)).rows;
  const prevRows = usePendingRows(prev ?? NONE, prevStart, data.start).rows;
  const live = useMemo(
    () =>
      cur && prev
        ? { expense: summarizeRows(curRows, prevRows, "expense", catalog, lang), income: summarizeRows(curRows, prevRows, "income", catalog, lang) }
        : data,
    [cur, prev, curRows, prevRows, catalog, lang, data],
  );
  const cats = live[kind];
  const total = cats.reduce((s, c) => s + c.total, 0);
  const count = cats.reduce((s, c) => s + c.count, 0);
  const open = cats.find((c) => c.name === openName) ?? null;

  const r = 45;
  const C = 2 * Math.PI * r;
  const arc = (amount: number) => (total > 0 ? (amount / total) * C : 0);
  const segments = cats.map((c, i) => ({
    ...c,
    len: arc(c.total),
    offset: arc(cats.slice(0, i).reduce((s, x) => s + x.total, 0)),
  }));

  const labels: Record<Preset["id"], string> = {
    today: t("আজ", "Today"),
    week: t("৭ দিন", "7 days"),
    month: t("এই মাস", "This month"),
    last: t("গত মাস", "Last month"),
  };
  const iconLink =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white transition hover:border-emerald-300";

  // "নিজে বাছুন": tap the start and the end on the calendar, then "দেখান".
  const [pick, setPick] = useState({ from: data.start, to: data.end, picking: false });
  const [view, setView] = useState(data.end.slice(0, 7));
  const applyCustom = () => {
    const [from, to] = pick.from <= pick.to ? [pick.from, pick.to] : [pick.to, pick.from];
    router.push(`/dashboard?from=${from}&to=${to}`);
  };

  return (
    <div className="space-y-3 px-4 pb-6 pt-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("বিশ্লেষণ", "Analytics")}</h2>
          <p className="text-sm text-slate-500">{t("কোন খাতে কত, তারিখ বেছে দেখুন", "What went where, for the dates you pick")}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/calendar" aria-label={t("খরচের ক্যালেন্ডার", "Spending calendar")} title={t("খরচের ক্যালেন্ডার", "Spending calendar")} className={iconLink}>
            <CalendarDays className="h-4.5 w-4.5 text-sky-600" aria-hidden="true" />
          </Link>
          <Link href="/year" aria-label={t("বছরের হিসাব", "Year in review")} title={t("বছরের হিসাব", "Year in review")} className={iconLink}>
            <BarChart3 className="h-4.5 w-4.5 text-orange-600" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="flex items-stretch gap-2">
        <nav aria-label={t("সময় বাছাই", "Pick a period")} className="grid flex-1 grid-cols-4 gap-0.5 rounded-2xl bg-slate-200/60 p-1">
          {data.presets.map((p) => (
            <Link
              key={p.id}
              href={p.href}
              aria-current={active === p.id ? "true" : undefined}
              className={`flex min-h-9 items-center justify-center rounded-xl text-[13px] font-bold transition ${
                active === p.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {labels[p.id]}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          aria-expanded={customOpen}
          onClick={() => setCustomOpen((o) => !o)}
          aria-label={t("নিজে তারিখ বাছুন", "Pick dates")}
          title={t("নিজে বাছুন", "Pick dates")}
          className={`flex w-11 shrink-0 items-center justify-center rounded-2xl border transition ${
            active === null || customOpen ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-200/80 bg-white text-slate-600 hover:border-emerald-300"
          }`}
        >
          <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      {customOpen && (
        <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3">
          <RangeCalendar
            from={pick.from}
            to={pick.to}
            today={data.today}
            view={view}
            onView={setView}
            picking={pick.picking}
            onChange={(from, to, picking) => setPick({ from, to, picking })}
          />
          <button
            type="button"
            onClick={applyCustom}
            className="min-h-11 w-full rounded-xl bg-emerald-700 text-sm font-bold text-white transition hover:bg-emerald-800"
          >
            {t("দেখান", "Show")}
          </button>
        </div>
      )}

      <p className="flex items-center justify-between text-sm font-semibold text-slate-800">
        <span className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          {rangeLabel(data.start, data.end, data.today, lang)}
        </span>
        <span className="text-xs text-slate-500">{t(`${bn(data.days)} দিন`, `${data.days} ${data.days === 1 ? "day" : "days"}`)}</span>
      </p>

      <AiSummary start={data.start} end={data.end} />

      <div role="group" aria-label={t("ব্যয় না আয়", "Spending or income")} className="grid grid-cols-2 rounded-2xl bg-slate-200/60 p-1">
        {(["expense", "income"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={`min-h-10 rounded-xl text-sm font-bold transition ${kind === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
          >
            {k === "expense" ? t("ব্যয়", "Spending") : t("আয়", "Income")}
          </button>
        ))}
      </div>

      {kind === "income" && incomeShut ? (
        <IncomeLocked />
      ) : (
      <div className={card}>
        {total === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            {kind === "expense" ? t("এই সময়ে কোনো ব্যয় নেই।", "No spending in this period.") : t("এই সময়ে কোনো আয় নেই।", "No income in this period.")}
          </p>
        ) : (
          <div className="flex flex-col items-center">
            <div className="relative my-1 flex items-center justify-center">
              <svg
                viewBox="0 0 120 120"
                className="h-48 w-48 -rotate-90"
                role="img"
                aria-label={`${kind === "expense" ? t("মোট ব্যয়", "Total spent") : t("মোট আয়", "Total income")} ${money(total)}: ${cats.map((c) => `${nameIn(c.name, lang)} ${money(c.total)}`).join(", ")}`}
              >
                <circle cx="60" cy="60" r={r} fill="transparent" className="stroke-slate-100" strokeWidth="14" />
                {segments.map((s) => (
                  <circle
                    key={s.name}
                    cx="60"
                    cy="60"
                    r={r}
                    fill="transparent"
                    stroke={s.color}
                    strokeWidth="14"
                    strokeDasharray={`${Math.max(s.len - (cats.length > 1 ? 1 : 0), 0)} ${C}`}
                    strokeDashoffset={-s.offset}
                    className="donut-segment"
                    onClick={() => setOpenName(s.name)}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-semibold text-slate-500">{kind === "expense" ? t("মোট ব্যয়", "Total spent") : t("মোট আয়", "Total income")}</span>
                <span className="font-num text-xl font-extrabold text-slate-900">{money(total)}</span>
                <span className="text-xs text-slate-500">{t(`${bn(count)}টি লেনদেন`, `${count} ${count === 1 ? "entry" : "entries"}`)}</span>
              </div>
            </div>

            <ul className="mt-3 w-full space-y-1.5">
              {cats.map((c) => {
                const pct = ((c.total / total) * 100).toFixed(1);
                return (
                  <li key={c.name}>
                    <button
                      type="button"
                      onClick={() => setOpenName(c.name)}
                      aria-haspopup="dialog"
                      className="flex w-full flex-col gap-1.5 rounded-xl bg-slate-50 px-2.5 py-2 text-left transition hover:bg-slate-100"
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                          <span className="truncate text-sm font-bold text-slate-800">{nameIn(c.name, lang)}</span>
                          <span className="shrink-0 text-xs text-slate-500">{t(`${bn(c.count)}টি`, `${c.count}`)}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          <span className="font-num text-sm font-extrabold text-slate-900">{money(c.total)}</span>
                          <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        </span>
                      </span>
                      <span className="flex w-full items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/70">
                          <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: c.color }} />
                        </span>
                        <span className="font-num w-11 text-right text-[11px] font-bold text-slate-500">{pct}%</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
      )}

      {open && !(kind === "income" && incomeShut) && (
        <CategorySheet
          cat={open}
          kind={kind}
          share={(open.total / total) * 100}
          range={rangeLabel(data.start, data.end, data.today, lang)}
          month={data.end.slice(0, 7) === data.today.slice(0, 7) ? null : data.end.slice(0, 7)}
          onClose={() => setOpenName(null)}
        />
      )}
    </div>
  );
}

function CategorySheet({
  cat,
  kind,
  share,
  range,
  month,
  onClose,
}: {
  cat: CatSummary;
  kind: Kind;
  share: number;
  range: string;
  /** The month the category page should open on; null for this month. */
  month: string | null;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const name = nameIn(cat.name, lang);
  const change = cat.prev > 0 ? Math.round(((cat.total - cat.prev) / cat.prev) * 100) : null;
  // More spending is bad news; more income is good news.
  const good = change !== null && (kind === "expense" ? change < 0 : change > 0);
  const tone = change === null || change === 0 ? "bg-slate-100 text-slate-600" : good ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700";
  const changeText =
    change === null
      ? t("আগের একই সময়ে ছিল না", "None in the period before")
      : change === 0
        ? t("আগের একই সময়ের মতোই", "Same as the period before")
        : t(`আগের একই সময়ের চেয়ে ${change > 0 ? "↑" : "↓"} ${bn(Math.abs(change))}%`, `${change > 0 ? "↑" : "↓"} ${Math.abs(change)}% vs the period before`);
  const maxSub = cat.subs[0]?.total ?? 0;
  const href = `/categories/${cat.slug}${month ? `?m=${month}` : ""}`;
  const monthName = month ? monthLabel(month, lang) : null;

  return (
    <Sheet
      title={
        <span className="flex items-center gap-2">
          <CatIcon name={cat.name} size="md" />
          {name}
        </span>
      }
      onClose={onClose}
    >
      <div className="space-y-4 px-5 pb-6 pt-4">
        <div className="rounded-2xl p-3.5" style={{ background: `color-mix(in srgb, ${cat.color} 10%, var(--card))` }}>
          <p className="text-xs font-semibold text-slate-600">{range}</p>
          <p className="font-num text-2xl font-extrabold text-slate-900">{money(cat.total)}</p>
          <p className="mt-0.5 text-xs text-slate-600">
            {kind === "expense"
              ? t(`মোট ব্যয়ের ${bn(Math.round(share))}% · ${bn(cat.count)}টি লেনদেন`, `${Math.round(share)}% of spending · ${cat.count} ${cat.count === 1 ? "entry" : "entries"}`)
              : t(`মোট আয়ের ${bn(Math.round(share))}% · ${bn(cat.count)}টি লেনদেন`, `${Math.round(share)}% of income · ${cat.count} ${cat.count === 1 ? "entry" : "entries"}`)}
          </p>
          <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>{changeText}</span>
        </div>

        {cat.subs.length > 0 && (
          <section>
            <h4 className="mb-2 text-sm font-bold text-slate-900">{t("কোন ধরনে কত", "By type")}</h4>
            <ul className="space-y-2">
              {cat.subs.map((s) => (
                <li key={s.name} className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-2.5 text-sm">
                  <span className={`truncate ${s.name ? "text-slate-800" : "text-slate-500"}`}>{s.name || t("ধরন দেওয়া নেই", "No type")}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <span className="block h-full rounded-full" style={{ width: `${maxSub ? (s.total / maxSub) * 100 : 0}%`, background: cat.color }} />
                  </span>
                  <span className="font-num text-right font-extrabold whitespace-nowrap text-slate-900">{money(s.total)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h4 className="mb-1 text-sm font-bold text-slate-900">{t("সাম্প্রতিক লেনদেন", "Recent entries")}</h4>
          <ul>
            {cat.recent.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{tx.note || tx.sub || name}</span>
                  <span className="text-xs text-slate-500">
                    {shortDate(tx.date, lang)}
                    {tx.sub ? ` · ${tx.sub}` : ""}
                  </span>
                </span>
                <span className="font-num shrink-0 text-sm font-extrabold text-slate-900">{money(tx.amount)}</span>
              </li>
            ))}
          </ul>
        </section>

        <Link
          href={href}
          className="flex min-h-12 items-center justify-center rounded-2xl bg-emerald-700 px-4 text-center text-sm font-bold text-white transition hover:bg-emerald-800"
        >
          {monthName
            ? t(`${monthName}-এ ${name}-এর সব লেনদেন`, `All ${name} entries in ${monthName}`)
            : t(`এই মাসে ${name}-এর সব লেনদেন`, `All ${name} entries this month`)}
        </Link>
      </div>
    </Sheet>
  );
}

/** "AI সারাংশ": a few observations about the period, written on request. */
function AiSummary({ start, end }: { start: string; end: string }) {
  const t = useT();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const ask = () => startTransition(async () => setResult(await summarizePeriod(start, end).catch(() => ({ ok: false, text: t("সারাংশ তৈরি করা গেল না।", "Couldn't write the summary.") }))));

  return (
    <section className="rounded-2xl border border-violet-200/80 bg-violet-50/70 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-violet-900">
          <Sparkles className="h-4 w-4" /> {t("AI সারাংশ", "AI summary")}
        </h3>
        <button
          type="button"
          onClick={ask}
          disabled={pending}
          className="rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-violet-700 disabled:opacity-60"
        >
          {pending ? t("ভাবছি…", "Thinking…") : result ? t("আবার লিখুন", "Write again") : t("দেখান", "Show me")}
        </button>
      </div>
      {result ? (
        <p aria-live="polite" className={`mt-2 whitespace-pre-line text-[13px] leading-relaxed ${result.ok ? "text-slate-800" : "text-rose-700"}`}>
          {result.text}
        </p>
      ) : null}
    </section>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function AnalyticsClient(props: import("react").ComponentProps<typeof AnalyticsView>) {
  useRememberScreen("dashboard", props);
  return <AnalyticsView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function AnalyticsRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="dashboard" fallback={children} view={(props: import("react").ComponentProps<typeof AnalyticsView>) => <AnalyticsView {...props} />} />;
}
