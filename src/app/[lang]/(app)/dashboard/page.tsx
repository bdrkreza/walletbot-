import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { dashboardData } from "../screen-data";
import AnalyticsClient from "./AnalyticsClient";

type Params = Promise<{ m?: string; from?: string; to?: string }>;

export default function DashboardPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="dashboard" />}>
        <AnalyticsClient data={figures({ searchParams })} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ searchParams }: { searchParams: Params }) {
  const range = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const props = await dashboardData(supabase, await getLang(), range);
  return props;
}
