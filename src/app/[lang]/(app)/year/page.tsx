import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { todayDhaka } from "@/lib/format";
import { getTransactionsBetween } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import YearClient, { YearRecall } from "./YearClient";

export default function YearPage({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <YearRecall>
            <PageSkeleton variant="year" />
          </YearRecall>
        }>
        <Year searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Year({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  const { y } = await searchParams;
  const supabase = await createClient();
  const thisYear = Number(todayDhaka().slice(0, 4));
  const year = /^\d{4}$/.test(y ?? "") && Number(y) >= 2000 && Number(y) <= thisYear ? Number(y) : thisYear;
  const rows = await getTransactionsBetween(supabase, `${year}-01-01`, `${year + 1}-01-01`);
  return <YearClient key={year} year={year} thisYear={thisYear} rows={rows} />;
}
