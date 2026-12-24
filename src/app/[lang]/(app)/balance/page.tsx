import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { balanceData } from "../screen-data";
import BalanceClient from "./BalanceClient";

export default function BalancePage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="balance" />}>
        <BalanceClient data={figures({ searchParams })} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const supabase = await createClient();
  return balanceData(supabase, d);
}
