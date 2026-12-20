import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { duesData } from "../screen-data";
import DuesClient, { DuesRecall } from "./DuesClient";

export default function DuesPage({ searchParams }: { searchParams: Promise<{ old?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <DuesRecall>
            <PageSkeleton variant="dues" />
          </DuesRecall>
        }>
        <Dues searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function Dues({ searchParams }: { searchParams: Promise<{ old?: string }> }) {
  const supabase = await createClient();
  const older = !!(await searchParams).old;
  return <DuesClient {...await duesData(supabase, older)} />;
}
