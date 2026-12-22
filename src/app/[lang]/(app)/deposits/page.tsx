import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { depositsData } from "../screen-data";
import DepositsClient, { DepositsRecall } from "./DepositsClient";

export default function DepositsPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <DepositsRecall>
            <PageSkeleton variant="deposits" />
          </DepositsRecall>
        }
      >
        <Deposits />
      </Suspense>
    </PageTransition>
  );
}

async function Deposits() {
  const supabase = await createClient();
  return <DepositsClient {...await depositsData(supabase)} />;
}
