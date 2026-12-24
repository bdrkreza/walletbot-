import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { duesData } from "../screen-data";
import DuesClient from "./DuesClient";

export default function DuesPage({ searchParams }: { searchParams: Promise<{ old?: string }> }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="dues" />}>
        <DuesClient data={figures({ searchParams })} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ searchParams }: { searchParams: Promise<{ old?: string }> }) {
  const supabase = await createClient();
  const older = !!(await searchParams).old;
  return duesData(supabase, older);
}
