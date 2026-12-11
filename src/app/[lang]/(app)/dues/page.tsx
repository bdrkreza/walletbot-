import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { todayDhaka } from "@/lib/format";
import { getOpenDebts, getSettledDebts } from "@/lib/queries";
import DuesClient from "./DuesClient";

export default function DuesPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="dues" />}>
      <Dues />
    </Suspense>
  );
}

async function Dues() {
  const supabase = await createClient();
  const [open, settled] = await Promise.all([getOpenDebts(supabase), getSettledDebts(supabase)]);
  return (
    <DuesClient
      today={todayDhaka()}
      debts={[...open.map((d) => ({ ...d, settled: false })), ...settled.map((d) => ({ ...d, settled: true }))]}
    />
  );
}
