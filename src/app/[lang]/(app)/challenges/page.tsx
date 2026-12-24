import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { challengesData } from "../screen-data";
import ChallengesClient from "./ChallengesClient";

export default function ChallengesPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="challenges" />}>
        <ChallengesClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return challengesData(supabase);
}
