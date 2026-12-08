import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/custom-categories";
import { currentMonth, isMonth, todayDhaka } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { getTransactions, getTransactionsBetween } from "@/lib/queries";
import AnalyticsClient, { type AnalyticsData } from "./AnalyticsClient";

type Params = Promise<{ m?: string }>;

export default function DashboardPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

const WEEKDAYS = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];
const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

async function Dashboard({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const lang = await getLang();
  const month = isMonth(m) ? m : currentMonth();

  // The week chart ends today, or on the month's last day for a past month.
  const [y, mo] = month.split("-").map(Number);
  const lastDay = `${month}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
  const today = todayDhaka();
  const end = month === currentMonth() ? today : lastDay;
  const start = addDays(end, -6);

  const [rows, weekRows, catalog] = await Promise.all([
    getTransactions(supabase, month),
    getTransactionsBetween(supabase, start, addDays(end, 1)),
    getCatalog(),
  ]);

  const byCat = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    const name = r.category?.name ?? "অন্যান্য";
    byCat.set(name, (byCat.get(name) ?? 0) + r.amount);
  }

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return {
      date,
      label: (lang === "en" ? WEEKDAYS_EN : WEEKDAYS)[new Date(`${date}T12:00:00Z`).getUTCDay()],
      value: weekRows.filter((r) => r.kind === "expense" && r.occurred_on === date).reduce((s, r) => s + r.amount, 0),
    };
  });

  const data: AnalyticsData = {
    categories: [...byCat.entries()]
      .map(([name, total]) => ({ name, total, color: catalog.colorFor(name) }))
      .sort((a, b) => b.total - a.total),
    week,
  };

  return <AnalyticsClient data={data} />;
}
