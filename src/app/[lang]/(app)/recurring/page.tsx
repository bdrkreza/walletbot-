import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { recurringData } from "../screen-data";
import RecurringClient from "./RecurringClient";

export default function RecurringPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="recurring" />}>
        <RecurringClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return recurringData(supabase);
}
