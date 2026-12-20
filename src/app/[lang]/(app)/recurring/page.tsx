import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { recurringData } from "../screen-data";
import RecurringClient, { RecurringRecall } from "./RecurringClient";

export default function RecurringPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <RecurringRecall>
            <PageSkeleton variant="recurring" />
          </RecurringRecall>
        }>
        <RecurringList />
      </Suspense>
    </PageTransition>
  );
}

async function RecurringList() {
  const supabase = await createClient();
  return <RecurringClient {...await recurringData(supabase)} />;
}
