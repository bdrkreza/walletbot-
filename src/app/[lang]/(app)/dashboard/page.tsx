import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { dashboardData } from "../screen-data";
import AnalyticsClient, { AnalyticsRecall } from "./AnalyticsClient";

type Params = Promise<{ m?: string; from?: string; to?: string }>;

export default function DashboardPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <AnalyticsRecall>
            <PageSkeleton variant="dashboard" />
          </AnalyticsRecall>
        }>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Dashboard({ searchParams }: { searchParams: Params }) {
  const range = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const props = await dashboardData(supabase, await getLang(), range);
  return <AnalyticsClient key={`${props.data.start}:${props.data.end}`} {...props} />;
}
