import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getLang } from "@/lib/i18n-server";
import { homeData } from "./screen-data";
import HomeClient, { HomeRecall } from "./HomeClient";

type Params = Promise<{ m?: string }>;

export default function HomePage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <HomeRecall>
            <PageSkeleton variant="home" />
          </HomeRecall>
        }>
        <Home searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Home({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const props = await homeData(supabase, await getLang(), m);
  return <HomeClient key={props.month ?? "now"} {...props} />;
}
