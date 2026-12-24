import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { billsData } from "../screen-data";
import BillsView from "./BillsView";

export default function BillsPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="bills" />}>
        <BillsView data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  return billsData(supabase, await getLang());
}
