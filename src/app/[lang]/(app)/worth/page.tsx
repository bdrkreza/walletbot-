import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getOpenDebts, getWalletTotals, missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import WorthClient, { WorthRecall, type Asset } from "./WorthClient";

export default function WorthPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <WorthRecall>
            <PageSkeleton variant="goals" />
          </WorthRecall>
        }>
        <Worth />
      </Suspense>
    </PageTransition>
  );
}

async function Worth() {
  const supabase = await createClient();
  const [assets, wallets, debts] = await Promise.all([
    supabase.from("assets").select("id, name, kind, amount").order("created_at"),
    getWalletTotals(supabase),
    getOpenDebts(supabase),
  ]);
  if (assets.error && !missingTable(assets.error)) throw new Error(assets.error.message);
  const list: Asset[] = (assets.data ?? []).map((a) => ({
    id: a.id as string,
    name: a.name as string,
    kind: a.kind as Asset["kind"],
    amount: Number(a.amount),
  }));
  let toReceive = 0;
  let toPay = 0;
  for (const d of debts) {
    if (d.direction === "lent") toReceive += d.amount;
    else toPay += d.amount;
  }
  return <WorthClient assets={list} missing={!!assets.error} wallets={wallets.totals} toReceive={toReceive} toPay={toPay} />;
}
