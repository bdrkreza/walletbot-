import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { budgetData } from "../screen-data";
import BudgetClient from "./BudgetClient";

type Params = Promise<{ m?: string }>;

export default function BudgetPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="budget" />}>
        <BudgetClient data={budget(searchParams)} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function budget(searchParams: Params) {
  const { m } = await searchParams;
  // Read request data (cookies) before the clock so this renders at request time.
  const supabase = await createClient();
  return budgetData(supabase, await getLang(), m);
}
