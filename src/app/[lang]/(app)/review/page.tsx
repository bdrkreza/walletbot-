import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { reviewData } from "../screen-data";
import ReviewClient, { ReviewRecall } from "./ReviewClient";

export default function ReviewPage({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <ReviewRecall>
            <PageSkeleton variant="review" />
          </ReviewRecall>
        }
      >
        <Review searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Review({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  const { y } = await searchParams;
  const supabase = await createClient();
  const data = await reviewData(supabase, y);
  return <ReviewClient key={data.year} {...data} />;
}
