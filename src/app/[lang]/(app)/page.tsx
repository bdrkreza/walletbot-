import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { dueReminders } from "@/lib/dues";
import { currentMonth, isMonth, monthRange, todayDhaka } from "@/lib/format";
import { getOpenDebts, getTransactions, getTransfersBetween, getWalletTotals, NO_WALLET_STATE } from "@/lib/queries";
import HomeClient from "./HomeClient";

type Params = Promise<{ m?: string }>;

export default function HomePage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Home searchParams={searchParams} />
    </Suspense>
  );
}

async function Home({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const thisMonth = month === currentMonth();
  const [rows, debts, transfers, wallets] = await Promise.all([
    getTransactions(supabase, month),
    getOpenDebts(supabase),
    getTransfersBetween(supabase, ...monthRange(month)),
    // Real balances are "now": shown with the current month only.
    thisMonth ? getWalletTotals(supabase) : NO_WALLET_STATE,
  ]);
  const dues = { toReceive: 0, toPay: 0, people: new Set(debts.map((d) => d.person)).size };
  for (const d of debts) dues[d.direction === "lent" ? "toReceive" : "toPay"] += d.amount;
  const reminders = dueReminders(debts, todayDhaka()).map((d) => ({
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
      month={thisMonth ? null : month}
    />
  );
}
