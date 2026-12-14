import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { dueReminders } from "@/lib/dues";
import { currentMonth, isMonth, monthRange, todayDhaka } from "@/lib/format";
import { getOpenDebts, getTransactions, getTransactionsBetween, getTransfersBetween, getWalletTotals, NO_WALLET_STATE } from "@/lib/queries";
import { UNUSUAL_DAYS, unusualSpending } from "@/lib/unusual";
import HomeClient from "./HomeClient";

type Params = Promise<{ m?: string }>;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function HomePage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="home" />}>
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
  const [rows, debts, transfers, wallets, recent] = await Promise.all([
    getTransactions(supabase, month),
    getOpenDebts(supabase),
    getTransfersBetween(supabase, ...monthRange(month)),
    // Real balances are "now": shown with the current month only.
    thisMonth ? getWalletTotals(supabase) : NO_WALLET_STATE,
    // Nine weeks of entries, to spot a category spent far more than usual this week.
    thisMonth ? getTransactionsBetween(supabase, addDays(today, -(UNUSUAL_DAYS - 1)), addDays(today, 1)) : [],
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
      month={thisMonth ? null : month}
    />
  );
}
