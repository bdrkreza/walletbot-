import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { todayDhaka } from "@/lib/format";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import GoalsClient, { GoalsRecall, type Goal } from "./GoalsClient";

export default function GoalsPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <GoalsRecall>
            <PageSkeleton variant="goals" />
          </GoalsRecall>
        }>
        <Goals />
      </Suspense>
    </PageTransition>
  );
}

async function Goals() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("goals").select("id, name, target, saved, deadline, color").order("created_at");
  if (error && !missingTable(error)) throw new Error(error.message);
  const goals: Goal[] = (data ?? []).map((g) => ({
    id: g.id as string,
    name: g.name as string,
    target: Number(g.target),
    saved: Number(g.saved),
    deadline: (g.deadline as string | null) ?? null,
    color: g.color as string,
  }));
  return <GoalsClient goals={goals} missing={!!error} today={todayDhaka()} />;
}
