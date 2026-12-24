import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { tripData } from "../screen-data";
import TripClient from "./TripClient";

export default function TripPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="trip" />}>
        <TripClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return tripData(supabase);
}
