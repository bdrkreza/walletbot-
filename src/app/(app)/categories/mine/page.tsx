import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getCatalog } from "@/lib/custom-categories";
import { getBudgets } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import MyCategoriesClient, { type Usage } from "./MyCategoriesClient";

export default function MyCategoriesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MyCategories />
    </Suspense>
  );
}

async function MyCategories() {
  const supabase = await createClient();
  const [catalog, budgets] = await Promise.all([getCatalog(), getBudgets(supabase)]);
  const ids = catalog.custom.map((c) => c.id);

  // How many transactions each of the user's categories holds, so deleting one says what moves.
  const usage: Record<string, Usage> = {};
  if (ids.length) {
    const { data } = await supabase.from("transactions").select("category_id, amount").in("category_id", ids);
    for (const r of data ?? []) {
      const u = (usage[r.category_id as string] ??= { count: 0, total: 0 });
      u.count += 1;
      u.total += Number(r.amount);
    }
  }

  return (
    <MyCategoriesClient
      usage={usage}
      budgets={Object.fromEntries(catalog.custom.map((c) => [c.id, budgets[c.name] ?? null]))}
    />
  );
}
