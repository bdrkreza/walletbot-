import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { isDate, monthRange, todayDhaka } from "@/lib/format";
import { getTransactionsBetween, getTransfersBetween } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import SearchClient from "./SearchClient";

type Params = Promise<Record<string, string | undefined>>;

/** Longest range searched at once, in days. */
const MAX_DAYS = 400;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function SearchPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<PageSkeleton variant="search" />}>
      <SearchClient data={figures({ searchParams })} />
    </Suspense>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const today = todayDhaka();
  // No period chosen: this month. A start without an end runs to today (the "30 days" presets).
  let to = isDate(params.to) ? params.to : isDate(params.from) ? today : addDays(monthRange(today.slice(0, 7))[1], -1);
  let from = isDate(params.from) ? params.from : `${to.slice(0, 7)}-01`;
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, -(MAX_DAYS - 1))) from = addDays(to, -(MAX_DAYS - 1));

  const [rows, transfers] = await Promise.all([
    getTransactionsBetween(supabase, from, addDays(to, 1)),
    getTransfersBetween(supabase, from, addDays(to, 1)),
  ]);
  return { rows, transfers, from, to, today };
}
