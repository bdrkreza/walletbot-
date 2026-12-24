import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { emiData } from "../screen-data";
import EmiClient from "./EmiClient";

export default function EmiPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="emi" />}>
        <EmiClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return emiData(supabase);
}
