import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { challengesData } from "../screen-data";
import ChallengesClient, { ChallengesRecall } from "./ChallengesClient";

export default function ChallengesPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <ChallengesRecall>
            <PageSkeleton variant="challenges" />
          </ChallengesRecall>
        }
      >
        <Challenges />
      </Suspense>
    </PageTransition>
  );
}

async function Challenges() {
  const supabase = await createClient();
  return <ChallengesClient {...await challengesData(supabase)} />;
}
