import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { calendarData } from "../screen-data";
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
  const props = await calendarData(supabase, m);
  return <CalendarClient key={props.month} {...props} />;
}
