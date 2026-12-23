import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { habitsData } from "../screen-data";
import HabitsClient, { HabitsRecall } from "./HabitsClient";

export default function HabitsPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <HabitsRecall>
            <PageSkeleton variant="habits" />
          </HabitsRecall>
        }
      >
        <Habits />
      </Suspense>
    </PageTransition>
  );
}

async function Habits() {
  const supabase = await createClient();
  return <HabitsClient {...await habitsData(supabase)} />;
}
