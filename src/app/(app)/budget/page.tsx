import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { EXPENSE_CATEGORIES, colorFor } from "@/lib/categories";
import { currentMonth, monthLabel } from "@/lib/format";
import { getBudgets, getTransactions } from "@/lib/queries";
import BudgetForm, { type BudgetRow } from "./BudgetForm";

export default function BudgetPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Budget />
    </Suspense>
  );
}

async function Budget() {
  // Read request data (cookies) before the clock so this renders at request time.
  const supabase = await createClient();
  const month = currentMonth();
  const [budgets, rows] = await Promise.all([
    getBudgets(supabase),
    getTransactions(supabase, month),
  ]);

  const spent = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    const name = r.category?.name ?? "অন্যান্য";
    spent.set(name, (spent.get(name) ?? 0) + r.amount);
  }

  const data: BudgetRow[] = EXPENSE_CATEGORIES.map((name) => ({
    name,
    color: colorFor(name),
    budget: budgets[name] ?? null,
    spent: spent.get(name) ?? 0,
  }));

  return (
    <main className="flex flex-col gap-4 px-5 py-5">
      <header>
        <h1 className="text-2xl font-bold">মাসিক বাজেট</h1>
        <p className="mt-1 text-sm text-muted">
          প্রতি মাসের জন্য ক্যাটাগরি ধরে সীমা দিন। খালি রাখলে সেই ক্যাটাগরিতে বাজেট থাকবে না।
          নিচের খরচ {monthLabel(month)}-এর।
        </p>
      </header>
      <BudgetForm rows={data} />
    </main>
  );
}
