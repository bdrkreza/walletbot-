import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { depositsData } from "../screen-data";
import DepositsClient from "./DepositsClient";

export default function DepositsPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="deposits" />}>
        <DepositsClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return depositsData(supabase);
}
