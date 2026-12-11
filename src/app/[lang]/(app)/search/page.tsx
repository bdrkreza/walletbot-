import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { isDate, todayDhaka } from "@/lib/format";
import { getTransactionsBetween, getTransfersBetween } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import SearchClient from "./SearchClient";

type Params = Promise<Record<string, string | undefined>>;

/** Longest range searched at once, in days. */
const MAX_DAYS = 400;
/** Range searched when none is chosen. */
const DEFAULT_DAYS = 90;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function SearchPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<PageSkeleton variant="search" />}>
      <Search searchParams={searchParams} />
    </Suspense>
  );
}

async function Search({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const today = todayDhaka();
  let to = isDate(params.to) ? params.to : today;
  let from = isDate(params.from) ? params.from : addDays(to, -(DEFAULT_DAYS - 1));
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, -(MAX_DAYS - 1))) from = addDays(to, -(MAX_DAYS - 1));

  const [rows, transfers] = await Promise.all([
    getTransactionsBetween(supabase, from, addDays(to, 1)),
    getTransfersBetween(supabase, from, addDays(to, 1)),
  ]);
  return <SearchClient key={`${from}:${to}`} rows={rows} transfers={transfers} from={from} to={to} today={today} />;
}
