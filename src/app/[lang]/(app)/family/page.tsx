import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { familyData } from "../screen-data";
import FamilyClient, { FamilyRecall } from "./FamilyClient";

export default function FamilyPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <FamilyRecall>
            <PageSkeleton variant="family" />
          </FamilyRecall>
        }
      >
        <Family />
      </Suspense>
    </PageTransition>
  );
}

async function Family() {
  const supabase = await createClient();
  return <FamilyClient {...await familyData(supabase)} />;
}
