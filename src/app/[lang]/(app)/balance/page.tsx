import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { balanceData } from "../screen-data";
import BalanceClient, { BalanceRecall } from "./BalanceClient";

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

async function Balance({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const supabase = await createClient();
  return <BalanceClient {...await balanceData(supabase, d)} />;
}
