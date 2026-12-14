import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { todayDhaka } from "@/lib/format";
import { isStandIn } from "@/lib/split-names";
import { createClient } from "@/lib/supabase/server";
import SplitClient from "./SplitClient";

export default function SplitPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="split" />}>
        <Split />
      </Suspense>
    </PageTransition>
  );
}

async function Split() {
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  // People the user has had dues with, newest first, as one-tap names.
  const { data } = await supabase.from("debts").select("person").order("created_at", { ascending: false }).limit(200);
  // Stand-ins ("বন্ধু ১") from earlier bills are not anyone in particular: not offered.
  const known = [...new Set((data ?? []).map((d) => String(d.person)))].filter((p) => !isStandIn(p)).slice(0, 10);
  return <SplitClient today={todayDhaka()} known={known} />;
}
