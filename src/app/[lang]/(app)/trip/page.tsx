import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { tripData } from "../screen-data";
import TripClient, { TripRecall } from "./TripClient";

export default function TripPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <TripRecall>
            <PageSkeleton variant="trip" />
          </TripRecall>
        }
      >
        <Trip />
      </Suspense>
    </PageTransition>
  );
}

async function Trip() {
  const supabase = await createClient();
  return <TripClient {...await tripData(supabase)} />;
}
