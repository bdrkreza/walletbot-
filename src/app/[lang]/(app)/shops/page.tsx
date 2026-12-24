import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { shopsData } from "../screen-data";
import ShopsClient from "./ShopsClient";

export default function ShopsPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="shops" />}>
        <ShopsClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return shopsData(supabase);
}
