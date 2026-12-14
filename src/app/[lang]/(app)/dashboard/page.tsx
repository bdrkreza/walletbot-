import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { catOf } from "@/lib/category-stats";
import { getCatalog } from "@/lib/custom-categories";
import { currentMonth, isDate, isMonth, shiftMonth, todayDhaka } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { getTransactionsBetween, type TxRow } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import AnalyticsClient, { type AnalyticsData, type CatSummary, type Preset } from "./AnalyticsClient";

type Params = Promise<{ m?: string; from?: string; to?: string }>;

export default function DashboardPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="dashboard" />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

/** Transactions shown in a category's sheet. */
const RECENT = 3;
/** Longest range the page will load, in days. */
const MAX_DAYS = 400;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;

const lastDayOf = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};

async function Dashboard({ searchParams }: { searchParams: Params }) {
  const { m, from, to } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const lang = await getLang();
  const today = todayDhaka();
  const now = currentMonth();

  // The range shown, both ends included: a chosen from–to, else a month (this one up to today).
  let start: string;
  let end: string;
  if (isDate(from) && isDate(to)) {
    [start, end] = from <= to ? [from, to] : [to, from];
    if (daysBetween(start, end) > MAX_DAYS) start = addDays(end, -(MAX_DAYS - 1));
  } else {
    const month = isMonth(m) ? m : now;
    start = `${month}-01`;
    end = month === now ? today : lastDayOf(month);
  }
  const days = daysBetween(start, end);
  // Compared with the same number of days just before.
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(days - 1));

  const [rows, prevRows, catalog] = await Promise.all([
    getTransactionsBetween(supabase, start, addDays(end, 1)),
    getTransactionsBetween(supabase, prevStart, start),
    getCatalog(),
  ]);

  const summarize = (kind: TxRow["kind"]): CatSummary[] => {
    const prev = new Map<string, number>();
    for (const r of prevRows) if (r.kind === kind) prev.set(catOf(r), (prev.get(catOf(r)) ?? 0) + r.amount);

    const byCat = new Map<string, TxRow[]>();
    for (const r of rows) {
      if (r.kind !== kind) continue;
      const list = byCat.get(catOf(r)) ?? [];
      list.push(r);
      byCat.set(catOf(r), list);
    }

    return [...byCat.entries()]
      .map(([name, list]): CatSummary => {
        const subs = new Map<string, number>();
        for (const r of list) {
          const sub = catalog.subName(name, r.sub, lang) ?? "";
          subs.set(sub, (subs.get(sub) ?? 0) + r.amount);
        }
        return {
          name,
          slug: catalog.slugFor(name),
          color: catalog.colorFor(name),
          total: list.reduce((s, r) => s + r.amount, 0),
          count: list.length,
          prev: prev.get(name) ?? 0,
          subs: [...subs.entries()].map(([sub, total]) => ({ name: sub, total })).sort((a, b) => b.total - a.total),
          // Rows come newest first.
          recent: list.slice(0, RECENT).map((r) => ({
            id: r.id,
            note: r.note,
            sub: catalog.subName(name, r.sub, lang),
            date: r.occurred_on,
            amount: r.amount,
          })),
        };
      })
      .sort((a, b) => b.total - a.total);
  };

  const lastMonth = shiftMonth(now, -1);
  const presets: Preset[] = [
    { id: "today", href: `/dashboard?from=${today}&to=${today}`, start: today, end: today },
    { id: "week", href: `/dashboard?from=${addDays(today, -6)}&to=${today}`, start: addDays(today, -6), end: today },
    { id: "month", href: "/dashboard", start: `${now}-01`, end: today },
    { id: "last", href: `/dashboard?m=${lastMonth}`, start: `${lastMonth}-01`, end: lastDayOf(lastMonth) },
  ];

  const data: AnalyticsData = {
    start,
    end,
    days,
    today,
    presets,
    expense: summarize("expense"),
    income: summarize("income"),
  };

  return <AnalyticsClient key={`${start}:${end}`} data={data} />;
}
