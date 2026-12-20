import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { emiData } from "../screen-data";
import EmiClient, { EmiRecall } from "./EmiClient";

export default function EmiPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <EmiRecall>
            <PageSkeleton variant="emi" />
          </EmiRecall>
        }>
        <Emi />
      </Suspense>
    </PageTransition>
  );
}

async function Emi() {
  const supabase = await createClient();
  return <EmiClient {...await emiData(supabase)} />;
}
