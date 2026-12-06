import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { EXPENSE_CATEGORIES, colorFor } from "@/lib/categories";
import { currentMonth, monthLabel, shiftMonth, todayDhaka } from "@/lib/format";
import { getBudgets, getSettings, getTransactions, type TxRow } from "@/lib/queries";
import BudgetClient, { type BudgetRow } from "./BudgetClient";

export default function BudgetPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Budget />
    </Suspense>
  );
}

function spentByCategory(rows: TxRow[]) {
  const spent = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    const name = r.category?.name ?? "অন্যান্য";
    spent.set(name, (spent.get(name) ?? 0) + r.amount);
  }
  return spent;
}

async function Budget() {
  // Read request data (cookies) before the clock so this renders at request time.
  const supabase = await createClient();
  const month = currentMonth();
  const [budgets, rows, lastRows, settings] = await Promise.all([
    getBudgets(supabase),
    getTransactions(supabase, month),
    getTransactions(supabase, shiftMonth(month, -1)),
    getSettings(supabase),
  ]);

  const spent = spentByCategory(rows);
  const lastSpent = spentByCategory(lastRows);

  const data: BudgetRow[] = EXPENSE_CATEGORIES.map((name) => ({
    name,
    color: colorFor(name),
    budget: budgets[name] ?? null,
    spent: spent.get(name) ?? 0,
    lastMonth: lastSpent.get(name) ?? 0,
  }));

  // Days left in the month, today included.
  const [y, m, d] = todayDhaka().split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const sum = (list: Map<string, number>) => [...list.values()].reduce((a, b) => a + b, 0);

  return (
    <BudgetClient
      rows={data}
      monthLabel={monthLabel(month)}
      daysLeft={daysInMonth - d + 1}
      monthlyBudget={settings.monthlyBudget}
      totalSpent={sum(spent)}
      lastTotalSpent={sum(lastSpent)}
      salary={{ amount: settings.salaryAmount, day: settings.salaryDay }}
      settingsMissing={settings.missing}
    />
  );
}
