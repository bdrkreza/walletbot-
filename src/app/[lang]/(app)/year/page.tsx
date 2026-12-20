import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { yearData } from "../screen-data";
import YearClient, { YearRecall } from "./YearClient";

export default function YearPage({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <YearRecall>
            <PageSkeleton variant="year" />
          </YearRecall>
        }>
        <Year searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Year({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  const { y } = await searchParams;
  const supabase = await createClient();
  const props = await yearData(supabase, y);
  return <YearClient key={props.year} {...props} />;
}
