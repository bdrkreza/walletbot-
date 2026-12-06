import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { currentMonth, isMonth } from "@/lib/format";
import { getTransactions } from "@/lib/queries";
import HomeClient from "./HomeClient";

type Params = Promise<{ m?: string }>;

export default function HomePage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Home searchParams={searchParams} />
    </Suspense>
  );
}

async function Home({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const rows = await getTransactions(supabase, month);
  return <HomeClient key={month} rows={rows} />;
}
