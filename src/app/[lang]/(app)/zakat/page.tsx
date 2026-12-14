import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getOpenDebts, getWalletTotals } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import ZakatClient from "./ZakatClient";

export default function ZakatPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="zakat" />}>
        <Zakat />
      </Suspense>
    </PageTransition>
  );
}

/** Starting figures from the app: what tracked wallets hold, money owed to the user, and owed by them. */
async function Zakat() {
  const supabase = await createClient();
  const [wallets, debts] = await Promise.all([getWalletTotals(supabase), getOpenDebts(supabase)]);
  const tracked = Object.values(wallets.totals);
  const cash = tracked.length ? Math.max(0, tracked.reduce((a, n) => a + (n ?? 0), 0)) : null;
  let owedToMe = 0;
  let iOwe = 0;
  for (const d of debts) {
    if (d.direction === "lent") owedToMe += d.amount;
    else iOwe += d.amount;
  }
  return <ZakatClient cash={cash} owedToMe={owedToMe} iOwe={iOwe} />;
}
