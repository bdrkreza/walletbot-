import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { shopsData } from "../screen-data";
import ShopsClient, { ShopsRecall } from "./ShopsClient";

export default function ShopsPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <ShopsRecall>
            <PageSkeleton variant="shops" />
          </ShopsRecall>
        }
      >
        <Shops />
      </Suspense>
    </PageTransition>
  );
}

async function Shops() {
  const supabase = await createClient();
  return <ShopsClient {...await shopsData(supabase)} />;
}
