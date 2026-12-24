import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getLang } from "@/lib/i18n-server";
import { homeData } from "./screen-data";
import HomeClient from "./HomeClient";

type Params = Promise<{ m?: string }>;

export default function HomePage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="home" />}>
        <HomeClient data={figures({ searchParams })} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const props = await homeData(supabase, await getLang(), m);
  return props;
}
