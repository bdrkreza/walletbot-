import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { taxData } from "../screen-data";
import TaxClient from "./TaxClient";

export default function TaxPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="tax" />}>
        <TaxClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return taxData(supabase);
}
