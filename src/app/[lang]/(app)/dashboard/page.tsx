import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getCatalog } from "@/lib/custom-categories";
import { currentMonth, isDate, isMonth, shiftMonth, todayDhaka } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { getTransactionsBetween, type TxRow } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { summarizeRows } from "@/lib/dashboard-summary";
import AnalyticsClient, { AnalyticsRecall, type AnalyticsData, type Preset } from "./AnalyticsClient";

type Params = Promise<{ m?: string; from?: string; to?: string }>;

export default function DashboardPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <AnalyticsRecall>
            <PageSkeleton variant="dashboard" />
          </AnalyticsRecall>
        }>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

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

  const summarize = (kind: TxRow["kind"]) => summarizeRows(rows, prevRows, kind, catalog, lang);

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
