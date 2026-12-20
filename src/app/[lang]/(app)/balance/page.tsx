import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { todayDhaka } from "@/lib/format";
import { getDebtMovesBetween, getTransactionsBetween, getTransfersBetween, getWalletTotals } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { WalletId } from "@/lib/wallets";
import BalanceClient, { BalanceRecall } from "./BalanceClient";

const RANGES = [30, 90, 365] as const;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function BalancePage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <BalanceRecall>
            <PageSkeleton variant="balance" />
          </BalanceRecall>
        }>
        <Balance searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

/**
 * The tracked wallets' total at the end of each day. Worked back from today's real balance: each
 * earlier day is the next day's balance less what came in that day, plus what went out.
 */
async function Balance({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const supabase = await createClient();
  const days = RANGES.find((r) => String(r) === d) ?? 30;
  const today = todayDhaka();
  const from = addDays(today, -(days - 1));

  const { totals } = await getWalletTotals(supabase);
  const tracked = Object.keys(totals) as WalletId[];
  if (tracked.length === 0) return <BalanceClient days={days} points={[]} tracked={false} />;

  const [rows, moves, dues] = await Promise.all([
    getTransactionsBetween(supabase, addDays(from, 1), addDays(today, 1)),
    getTransfersBetween(supabase, addDays(from, 1), addDays(today, 1)),
    getDebtMovesBetween(supabase, addDays(from, 1), addDays(today, 1)),
  ]);
  const isTracked = (w: WalletId) => tracked.includes(w);
  const net = new Map<string, number>();
  const add = (date: string, n: number) => net.set(date, (net.get(date) ?? 0) + n);
  for (const r of rows) if (isTracked(r.wallet)) add(r.occurred_on, r.kind === "income" ? r.amount : -r.amount);
  for (const x of moves) {
    if (isTracked(x.to)) add(x.occurred_on, x.amount);
    if (isTracked(x.from)) add(x.occurred_on, -x.amount);
  }
  for (const m of dues) if (isTracked(m.wallet)) add(m.date, m.amount);

  let balance = tracked.reduce((a, w) => a + (totals[w] ?? 0), 0);
  const points: { date: string; balance: number }[] = [];
  for (let date = today; date >= from; date = addDays(date, -1)) {
    points.push({ date, balance: Math.round(balance) });
    balance -= net.get(date) ?? 0;
  }
  return <BalanceClient days={days} points={points.reverse()} tracked />;
}
