import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { isDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { warrantyData } from "../screen-data";
import WarrantyClient, { WarrantyRecall, type WarrantyPrefill } from "./WarrantyClient";

type Params = Promise<{ name?: string; on?: string; amount?: string; tx?: string }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function WarrantyPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <WarrantyRecall>
            <PageSkeleton variant="warranty" />
          </WarrantyRecall>
        }
      >
        <Warranties searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

/**
 * Opened from an expense's menu on Home (?name=…&on=…&amount=…&tx=…): the add sheet opens filled
 * in from it. Each value is checked; one that doesn't read right is left out.
 */
function prefillFrom(q: Awaited<Params>): WarrantyPrefill | null {
  if (!q.name && !q.tx) return null;
  const amount = Number(q.amount);
  return {
    name: String(q.name ?? "").slice(0, 60),
    bought: isDate(q.on) ? q.on : "",
    amount: Number.isFinite(amount) && amount > 0 && amount < 1e11 ? amount : null,
    tx: q.tx && UUID.test(q.tx) ? q.tx : null,
  };
}

async function Warranties({ searchParams }: { searchParams: Params }) {
  const supabase = await createClient();
  const [props, q] = await Promise.all([warrantyData(supabase), searchParams]);
  const prefill = prefillFrom(q);
  if (prefill && !prefill.bought) prefill.bought = props.today;
  return <WarrantyClient {...props} prefill={prefill} />;
}
