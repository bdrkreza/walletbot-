import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { remittanceData } from "../screen-data";
import RemittanceClient, { RemittanceRecall } from "./RemittanceClient";

export default function RemittancePage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <RemittanceRecall>
            <PageSkeleton variant="remittance" />
          </RemittanceRecall>
        }
      >
        <Remittances />
      </Suspense>
    </PageTransition>
  );
}

async function Remittances() {
  const supabase = await createClient();
  return <RemittanceClient {...await remittanceData(supabase)} />;
}
