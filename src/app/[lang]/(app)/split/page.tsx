import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { splitData, splitPrefill } from "../screen-data";
import SplitClient from "./SplitClient";

type Query = Promise<Record<string, string | string[] | undefined>>;

export default function SplitPage({ searchParams }: { searchParams: Query }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="split" />}>
        <SplitClient data={figures(searchParams)} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures(searchParams: Query) {
  const supabase = await createClient();
  const [data, prefill] = await Promise.all([splitData(supabase), searchParams.then((q) => splitPrefill(supabase, q))]);
  return { ...data, prefill };
}
