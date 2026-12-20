import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { todayDhaka } from "@/lib/format";
import { getInstallments } from "@/lib/installments";
import { createClient } from "@/lib/supabase/server";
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
  const { items, missing } = await getInstallments(supabase);
  return <EmiClient items={items} missing={missing} today={todayDhaka()} />;
}
