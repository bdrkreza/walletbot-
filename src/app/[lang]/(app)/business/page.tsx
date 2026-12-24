import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { businessData } from "../screen-data";
import BusinessClient from "./BusinessClient";

export default function BusinessPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="business" />}>
        <BusinessClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return businessData(supabase);
}
