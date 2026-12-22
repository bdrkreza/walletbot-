import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { splitData } from "../screen-data";
import SplitClient, { SplitRecall } from "./SplitClient";

export default function SplitPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <SplitRecall>
            <PageSkeleton variant="split" />
          </SplitRecall>
        }
      >
        <Split />
      </Suspense>
    </PageTransition>
  );
}

async function Split() {
  const supabase = await createClient();
  return <SplitClient {...await splitData(supabase)} />;
}
