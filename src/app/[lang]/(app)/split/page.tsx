import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { todayDhaka } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import SplitClient from "./SplitClient";

export default function SplitPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="split" />}>
      <Split />
    </Suspense>
  );
}

async function Split() {
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  // People the user has had dues with, newest first, as one-tap names.
  const { data } = await supabase.from("debts").select("person").order("created_at", { ascending: false }).limit(200);
  const known = [...new Set((data ?? []).map((d) => String(d.person)))].slice(0, 10);
  return <SplitClient today={todayDhaka()} known={known} />;
}
