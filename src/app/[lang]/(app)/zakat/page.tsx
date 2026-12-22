import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { zakatData } from "../screen-data";
import ZakatClient, { ZakatRecall } from "./ZakatClient";

export default function ZakatPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <ZakatRecall>
            <PageSkeleton variant="zakat" />
          </ZakatRecall>
        }
      >
        <Zakat />
      </Suspense>
    </PageTransition>
  );
}

async function Zakat() {
  const supabase = await createClient();
  return <ZakatClient {...await zakatData(supabase)} />;
}
