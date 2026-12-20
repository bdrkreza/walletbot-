import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { byCategory, eventRows, getEventBudgets } from "@/lib/events";
import { todayDhaka } from "@/lib/format";
import { getTransactionsBetween } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import EventsClient, { EventsRecall, type EventView } from "./EventsClient";

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function EventsPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <EventsRecall>
            <PageSkeleton variant="events" />
          </EventsRecall>
        }>
        <Events />
      </Suspense>
    </PageTransition>
  );
}

async function Events() {
  const supabase = await createClient();
  const today = todayDhaka();
  const { items, missing } = await getEventBudgets(supabase);

  // One read covering every event's days.
  let rows: Awaited<ReturnType<typeof getTransactionsBetween>> = [];
  if (items.length) {
    const from = items.reduce((m, e) => (e.startOn < m ? e.startOn : m), items[0].startOn);
    const to = items.reduce((m, e) => (e.endOn > m ? e.endOn : m), items[0].endOn);
    rows = await getTransactionsBetween(supabase, from, addDays(to, 1));
  }
  const events: EventView[] = items.map((e) => {
    const mine = eventRows(e, rows);
    return { ...e, spent: mine.reduce((s, r) => s + r.amount, 0), count: mine.length, cats: byCategory(mine).slice(0, 4) };
  });
  return <EventsClient events={events} missing={missing} today={today} />;
}
