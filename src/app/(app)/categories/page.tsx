import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { categoryStats } from "@/lib/category-stats";
import { currentMonth, isMonth, monthLabel, shiftMonth } from "@/lib/format";
import { getCatalog } from "@/lib/custom-categories";
import { getBudgets, getTransactions } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import CategoriesClient from "./CategoriesClient";

type Params = Promise<{ m?: string }>;

export default function CategoriesPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Categories searchParams={searchParams} />
    </Suspense>
  );
}

async function Categories({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const [rows, lastRows, budgets, catalog] = await Promise.all([
    getTransactions(supabase, month),
    getTransactions(supabase, shiftMonth(month, -1)),
    getBudgets(supabase),
    getCatalog(),
  ]);

  return (
    <CategoriesClient
      key={month}
      ym={month}
      current={currentMonth()}
      monthLabel={monthLabel(month)}
      expense={categoryStats(catalog, rows, "expense", lastRows, budgets)}
      income={categoryStats(catalog, rows, "income", lastRows)}
    />
  );
}
