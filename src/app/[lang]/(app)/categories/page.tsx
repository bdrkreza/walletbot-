import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getCatalog } from "@/lib/custom-categories";
import { getBudgets } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import CategoriesClient from "./CategoriesClient";
import type { Usage } from "./DeleteDialog";

export default function CategoriesPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="categories" />}>
        <Categories />
      </Suspense>
    </PageTransition>
  );
}

async function Categories() {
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

  return <CategoriesClient usage={usage} budgets={budgets} />;
}
