import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { yearData } from "../screen-data";
import YearClient from "./YearClient";

export default function YearPage({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="year" />}>
        <YearClient data={figures({ searchParams })} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  const { y } = await searchParams;
  const supabase = await createClient();
  const props = await yearData(supabase, y);
  return props;
}
