import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { goalsData } from "../screen-data";
import GoalsClient, { GoalsRecall } from "./GoalsClient";

export default function GoalsPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <GoalsRecall>
            <PageSkeleton variant="goals" />
          </GoalsRecall>
        }>
        <Goals />
      </Suspense>
    </PageTransition>
  );
}

async function Goals() {
  const supabase = await createClient();
  return <GoalsClient {...await goalsData(supabase)} />;
}
