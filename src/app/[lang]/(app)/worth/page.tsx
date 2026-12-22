import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { worthData } from "../screen-data";
import WorthClient, { WorthRecall } from "./WorthClient";

export default function WorthPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <WorthRecall>
            <PageSkeleton variant="worth" />
          </WorthRecall>
        }>
        <Worth />
      </Suspense>
    </PageTransition>
  );
}

async function Worth() {
  const supabase = await createClient();
  return <WorthClient {...await worthData(supabase)} />;
}
