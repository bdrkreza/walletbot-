import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import PageTransition from "@/components/PageTransition";
import { todayDhaka } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { getInstallments } from "@/lib/installments";
import { getOpenDebts } from "@/lib/queries";
import { getRecurring } from "@/lib/recurring";
import { createClient } from "@/lib/supabase/server";
import { upcoming } from "@/lib/upcoming";
import BillsView from "./BillsView";

export default function BillsPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="recurring" />}>
        <Bills />
      </Suspense>
    </PageTransition>
  );
}

/** What is coming in the next 30 days: repeating bills, installments and dues, with what to keep ready. */
async function Bills() {
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const [lang, recurring, installments, debts] = await Promise.all([getLang(), getRecurring(supabase), getInstallments(supabase), getOpenDebts(supabase)]);
  const today = todayDhaka();
  return <BillsView items={upcoming({ recurring: recurring.items, installments: installments.items, debts }, today)} today={today} lang={lang} />;
}
