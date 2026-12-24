import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { zakatData } from "../screen-data";
import ZakatClient from "./ZakatClient";

export default function ZakatPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="zakat" />}>
        <ZakatClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return zakatData(supabase);
}
