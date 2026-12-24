import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { powerData } from "../screen-data";
import PowerClient from "./PowerClient";

export default function PowerPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="power" />}>
        <PowerClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return powerData(supabase);
}
