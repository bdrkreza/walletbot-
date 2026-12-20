import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getRecurring } from "@/lib/recurring";
import { createClient } from "@/lib/supabase/server";
import { todayDhaka } from "@/lib/format";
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
  const { items, missing } = await getRecurring(supabase);
  return <RecurringClient items={items} missing={missing} today={todayDhaka()} />;
}
