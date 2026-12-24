import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { habitsData } from "../screen-data";
import HabitsClient from "./HabitsClient";

export default function HabitsPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="habits" />}>
        <HabitsClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return habitsData(supabase);
}
