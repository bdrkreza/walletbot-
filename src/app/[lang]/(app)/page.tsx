import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { dueReminders } from "@/lib/dues";
import { currentMonth, isMonth, monthRange, shiftMonth, todayDhaka } from "@/lib/format";
import { monthSummary, SUMMARY_DAYS } from "@/lib/month-summary";
import { getOpenDebts, getSettings, getTransactions, getTransactionsBetween, getTransfersBetween, getWalletTotals, NO_WALLET_STATE } from "@/lib/queries";
import { UNUSUAL_DAYS, unusualSpending } from "@/lib/unusual";
import { weekOf } from "@/lib/insights";
import { getLang } from "@/lib/i18n-server";
import HomeClient, { HomeRecall } from "./HomeClient";

type Params = Promise<{ m?: string }>;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function HomePage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <HomeRecall>
            <PageSkeleton variant="home" />
          </HomeRecall>
        }>
        <Home searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Home({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const thisMonth = month === currentMonth();
  const today = todayDhaka();
  // In a new month's first days, the month just ended is summed up (with the one before it, to compare).
  const last = thisMonth && Number(today.slice(8)) <= SUMMARY_DAYS ? shiftMonth(month, -1) : null;
  const [rows, debts, transfers, wallets, recent, lastRows, beforeRows, settings, insight, lang] = await Promise.all([
    getTransactions(supabase, month),
    getOpenDebts(supabase),
    getTransfersBetween(supabase, ...monthRange(month)),
    // Real balances are "now": shown with the current month only.
    thisMonth ? getWalletTotals(supabase) : NO_WALLET_STATE,
    // Nine weeks of entries, to spot a category spent far more than usual this week.
    thisMonth ? getTransactionsBetween(supabase, addDays(today, -(UNUSUAL_DAYS - 1)), addDays(today, 1)) : [],
    last ? getTransactions(supabase, last) : [],
    last ? getTransactions(supabase, shiftMonth(last, -1)) : [],
    // The month's budget, for what can still be spent today.
    thisMonth ? getSettings(supabase) : null,
    // This week's advice, when it has been made (else Home asks for it: /api/insights).
    thisMonth
      ? supabase
          .from("insights")
          .select("week, lang, lines")
          .eq("week", weekOf(today))
          .maybeSingle()
          .then(({ data }) => data as { week: string; lang: string; lines: string[] } | null)
      : null,
    getLang(),
  ]);
  const unusual = unusualSpending(recent, today);
  const dues = { toReceive: 0, toPay: 0, people: new Set(debts.map((d) => d.person)).size };
  for (const d of debts) dues[d.direction === "lent" ? "toReceive" : "toPay"] += d.amount;
  const reminders = dueReminders(debts, today).map((d) => ({
    id: d.id,
    person: d.person,
    amount: d.amount,
    direction: d.direction,
    state: d.state,
  }));
  return (
    <HomeClient
      key={month}
      rows={rows}
      transfers={transfers}
      totals={wallets.totals}
      lows={wallets.lows}
      dues={dues}
      reminders={reminders}
      unusual={unusual}
      lastMonth={last ? monthSummary(last, lastRows, beforeRows) : null}
      budget={settings?.monthlyBudget ?? null}
      insight={thisMonth ? (insight && insight.lang === lang ? { week: insight.week, lines: insight.lines } : { week: weekOf(today), lines: null }) : null}
      month={thisMonth ? null : month}
    />
  );
}
