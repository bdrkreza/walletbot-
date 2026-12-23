import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { powerData } from "../screen-data";
import PowerClient, { PowerRecall } from "./PowerClient";

export default function PowerPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <PowerRecall>
            <PageSkeleton variant="power" />
          </PowerRecall>
        }
      >
        <Power />
      </Suspense>
    </PageTransition>
  );
}

async function Power() {
  const supabase = await createClient();
  return <PowerClient {...await powerData(supabase)} />;
}
