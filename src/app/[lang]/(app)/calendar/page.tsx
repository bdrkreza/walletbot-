import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { currentMonth, isMonth, todayDhaka } from "@/lib/format";
import { getTransactions } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import CalendarClient, { CalendarRecall } from "./CalendarClient";

export default function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <CalendarRecall>
            <PageSkeleton variant="calendar" />
          </CalendarRecall>
        }>
        <Calendar searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const rows = (await getTransactions(supabase, month)).filter((r) => r.kind === "expense");
  return <CalendarClient key={month} month={month} rows={rows} today={todayDhaka()} />;
}
