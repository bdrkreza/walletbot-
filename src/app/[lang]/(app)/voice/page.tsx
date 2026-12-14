import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getLang } from "@/lib/i18n-server";
import { currentMonth, todayDhaka, weekdayLine } from "@/lib/format";
import { getTransactions, type TxRow } from "@/lib/queries";
import VoiceClient from "./VoiceClient";

export default function VoicePage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="voice" />}>
        <Voice />
      </Suspense>
    </PageTransition>
  );
}

async function Voice() {
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const today = todayDhaka();

  let rows: TxRow[] = [];
  try {
    rows = (await getTransactions(supabase, currentMonth())).filter((r) => r.occurred_on === today).reverse();
  } catch (error) {
    console.error("today's entries load failed", error);
  }

  return <VoiceClient dateLine={weekdayLine(today, await getLang())} todayRows={rows} />;
}
