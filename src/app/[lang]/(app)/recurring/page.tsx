import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getRecurring } from "@/lib/recurring";
import { createClient } from "@/lib/supabase/server";
import { todayDhaka } from "@/lib/format";
import RecurringClient from "./RecurringClient";

export default function RecurringPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="recurring" />}>
      <RecurringList />
    </Suspense>
  );
}

async function RecurringList() {
  const supabase = await createClient();
  const { items, missing } = await getRecurring(supabase);
  return <RecurringClient items={items} missing={missing} today={todayDhaka()} />;
}
