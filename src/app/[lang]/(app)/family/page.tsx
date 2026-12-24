import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { familyData } from "../screen-data";
import FamilyClient from "./FamilyClient";

export default function FamilyPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="family" />}>
        <FamilyClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return familyData(supabase);
}
