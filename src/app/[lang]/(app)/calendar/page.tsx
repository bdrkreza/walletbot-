import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { calendarData } from "../screen-data";
import CalendarClient from "./CalendarClient";

export default function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="calendar" />}>
        <CalendarClient data={figures({ searchParams })} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const supabase = await createClient();
  const props = await calendarData(supabase, m);
  return props;
}
