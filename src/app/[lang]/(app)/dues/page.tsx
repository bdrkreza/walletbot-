import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { todayDhaka } from "@/lib/format";
import { getOpenDebts, getSettledDebts } from "@/lib/queries";
import DuesClient, { DuesRecall } from "./DuesClient";

/** How many settled dues come at first, and with "show older" (`?old=1`). */
const RECENT = 20;
const OLDER = 500;

export default function DuesPage({ searchParams }: { searchParams: Promise<{ old?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <DuesRecall>
            <PageSkeleton variant="dues" />
          </DuesRecall>
        }>
        <Dues searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Dues({ searchParams }: { searchParams: Promise<{ old?: string }> }) {
  const supabase = await createClient();
  const older = !!(await searchParams).old;
  const [open, settled] = await Promise.all([getOpenDebts(supabase), getSettledDebts(supabase, older ? OLDER : RECENT)]);
  return (
    <DuesClient
      today={todayDhaka()}
      moreSettled={!older && settled.length >= RECENT}
      debts={[...open.map((d) => ({ ...d, settled: false })), ...settled.map((d) => ({ ...d, settled: true }))]}
    />
  );
}
