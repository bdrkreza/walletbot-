import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { splitData, splitPrefill } from "../screen-data";
import SplitClient, { SplitRecall } from "./SplitClient";

type Query = Promise<Record<string, string | string[] | undefined>>;

export default function SplitPage({ searchParams }: { searchParams: Query }) {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <SplitRecall>
            <PageSkeleton variant="split" />
          </SplitRecall>
        }
      >
        <Split searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Split({ searchParams }: { searchParams: Query }) {
  const supabase = await createClient();
  const [data, prefill] = await Promise.all([splitData(supabase), searchParams.then((q) => splitPrefill(supabase, q))]);
  return <SplitClient {...data} prefill={prefill} />;
}
