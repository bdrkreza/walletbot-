import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { eventsData } from "../screen-data";
import EventsClient, { EventsRecall } from "./EventsClient";

export default function EventsPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <EventsRecall>
            <PageSkeleton variant="events" />
          </EventsRecall>
        }>
        <Events />
      </Suspense>
    </PageTransition>
  );
}

async function Events() {
  const supabase = await createClient();
  return <EventsClient {...await eventsData(supabase)} />;
}
