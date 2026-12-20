import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { budgetData } from "../screen-data";
import BudgetClient, { BudgetRecall } from "./BudgetClient";

type Params = Promise<{ m?: string }>;

export default function BudgetPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <BudgetRecall>
            <PageSkeleton variant="budget" />
          </BudgetRecall>
        }>
        <Budget searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Budget({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // Read request data (cookies) before the clock so this renders at request time.
  const supabase = await createClient();
  return <BudgetClient {...await budgetData(supabase, await getLang(), m)} />;
}
