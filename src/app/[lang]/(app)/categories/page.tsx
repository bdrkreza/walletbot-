import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { categoryStats, catOf } from "@/lib/category-stats";
import { currentMonth, isMonth, monthLabel, shiftMonth } from "@/lib/format";
import { getCatalog } from "@/lib/custom-categories";
import { getLang } from "@/lib/i18n-server";
import { getBudgets, getTransactions, type TxRow } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import CategoriesClient from "./CategoriesClient";

type Params = Promise<{ m?: string }>;

/** Transactions shown in a category's pop-up. */
const RECENT = 3;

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
  const lang = await getLang();
  const [rows, lastRows, budgets, catalog] = await Promise.all([
    getTransactions(supabase, month),
    getTransactions(supabase, shiftMonth(month, -1)),
    getBudgets(supabase),
    getCatalog(),
  ]);

  // Each category's latest few transactions (rows come newest first), for its pop-up.
  const recent: Record<string, TxRow[]> = {};
  for (const r of rows) {
    const list = (recent[`${r.kind}:${catOf(r)}`] ??= []);
    if (list.length < RECENT) list.push(r);
  }

  return (
    <CategoriesClient
      key={month}
      ym={month}
      current={currentMonth()}
      monthLabel={monthLabel(month, lang)}
      expense={categoryStats(catalog, rows, "expense", lastRows, budgets)}
      income={categoryStats(catalog, rows, "income", lastRows)}
      recent={recent}
    />
  );
}
