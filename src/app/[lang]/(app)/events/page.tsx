import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { eventsData } from "../screen-data";
import EventsClient from "./EventsClient";

export default function EventsPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="events" />}>
        <EventsClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return eventsData(supabase);
}
