import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getTransactionsBetween } from "@/lib/queries";
import { todayDhaka } from "@/lib/format";
import { addDays } from "@/lib/challenges";
import { reviewYear } from "@/lib/year-review";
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
  const today = todayDhaka();
  const thisYear = Number(today.slice(0, 4));
  const year = /^\d{4}$/.test(y ?? "") && Number(y) >= 2000 && Number(y) <= thisYear ? Number(y) : reviewYear(today);

  // The year before, to the same day for the year still going, so the two are fair to compare.
  // 29 February has no twin: the 28th stands in.
  const sameDay = `${year - 1}-${today.slice(5) === "02-29" ? "02-28" : today.slice(5)}`;
  const beforeUntil = year === thisYear ? sameDay : `${year - 1}-12-31`;

  const [rows, earlier, first] = await Promise.all([
    getTransactionsBetween(supabase, `${year}-01-01`, `${year + 1}-01-01`),
    getTransactionsBetween(supabase, `${year - 1}-01-01`, addDays(beforeUntil, 1)),
    supabase.from("transactions").select("occurred_on").order("occurred_on").limit(1).maybeSingle(),
  ]);
  const spentBefore = earlier.reduce((sum, r) => (r.kind === "expense" ? sum + r.amount : sum), 0);

  return (
    <ReviewClient
      key={year}
      year={year}
      today={today}
      rows={rows}
      since={(first.data?.occurred_on as string | undefined) ?? null}
      before={spentBefore > 0 ? Math.round(spentBefore) : null}
    />
  );
}
