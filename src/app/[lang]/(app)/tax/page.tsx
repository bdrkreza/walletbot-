import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { taxData } from "../screen-data";
import TaxClient, { TaxRecall } from "./TaxClient";

export default function TaxPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <TaxRecall>
            <PageSkeleton variant="tax" />
          </TaxRecall>
        }
      >
        <Tax />
      </Suspense>
    </PageTransition>
  );
}

async function Tax() {
  const supabase = await createClient();
  return <TaxClient {...await taxData(supabase)} />;
}
