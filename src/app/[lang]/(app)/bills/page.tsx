import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { billsData } from "../screen-data";
import BillsView, { BillsRecall } from "./BillsView";

export default function BillsPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <BillsRecall>
            <PageSkeleton variant="recurring" />
          </BillsRecall>
        }>
        <Bills />
      </Suspense>
    </PageTransition>
  );
}

async function Bills() {
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  return <BillsView {...await billsData(supabase, await getLang())} />;
}
