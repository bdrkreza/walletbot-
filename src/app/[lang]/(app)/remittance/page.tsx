import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { remittanceData } from "../screen-data";
import RemittanceClient from "./RemittanceClient";

export default function RemittancePage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="remittance" />}>
        <RemittanceClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return remittanceData(supabase);
}
