import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { worthData } from "../screen-data";
import WorthClient from "./WorthClient";

export default function WorthPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="worth" />}>
        <WorthClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return worthData(supabase);
}
