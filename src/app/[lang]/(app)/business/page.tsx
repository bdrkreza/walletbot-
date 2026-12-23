import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { businessData } from "../screen-data";
import BusinessClient, { BusinessRecall } from "./BusinessClient";

export default function BusinessPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <BusinessRecall>
            <PageSkeleton variant="business" />
          </BusinessRecall>
        }
      >
        <Business />
      </Suspense>
    </PageTransition>
  );
}

async function Business() {
  const supabase = await createClient();
  return <BusinessClient {...await businessData(supabase)} />;
}
