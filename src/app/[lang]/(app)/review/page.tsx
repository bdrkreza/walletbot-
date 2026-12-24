import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { reviewData } from "../screen-data";
import ReviewClient from "./ReviewClient";

export default function ReviewPage({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="review" />}>
        <ReviewClient data={figures({ searchParams })} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  const { y } = await searchParams;
  const supabase = await createClient();
  const data = await reviewData(supabase, y);
  return data;
}
