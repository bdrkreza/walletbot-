import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { goalsData } from "../screen-data";
import GoalsClient from "./GoalsClient";

export default function GoalsPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="goals" />}>
        <GoalsClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return goalsData(supabase);
}
