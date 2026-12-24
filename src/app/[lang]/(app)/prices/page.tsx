import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { pricesData } from "../screen-data";
import PricesClient from "./PricesClient";

export default function PricesPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="prices" />}>
        <PricesClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return pricesData(supabase);
}
