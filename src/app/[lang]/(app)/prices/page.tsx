import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { pricesData } from "../screen-data";
import PricesClient, { PricesRecall } from "./PricesClient";

export default function PricesPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <PricesRecall>
            <PageSkeleton variant="prices" />
          </PricesRecall>
        }
      >
        <Prices />
      </Suspense>
    </PageTransition>
  );
}

async function Prices() {
  const supabase = await createClient();
  return <PricesClient {...await pricesData(supabase)} />;
}
