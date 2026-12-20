import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/custom-categories";
import { currentMonth, isMonth, monthLabel, shiftMonth, todayDhaka } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { getBudgets, getSettings, getTransactions, type TxRow } from "@/lib/queries";
import BudgetClient, { BudgetRecall, type BudgetRow } from "./BudgetClient";

type Params = Promise<{ m?: string }>;

export default function BudgetPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={
          <BudgetRecall>
            <PageSkeleton variant="budget" />
          </BudgetRecall>
        }>
        <Budget searchParams={searchParams} />
      </Suspense>
    </PageTransition>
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

async function Budget({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  // Read request data (cookies) before the clock so this renders at request time.
  const supabase = await createClient();
  const lang = await getLang();
  const month = isMonth(m) ? m : currentMonth();
  const [budgets, rows, lastRows, settings, catalog] = await Promise.all([
    getBudgets(supabase),
    getTransactions(supabase, month),
    getTransactions(supabase, shiftMonth(month, -1)),
    getSettings(supabase),
    getCatalog(),
  ]);

  const spent = spentByCategory(rows);
  const lastSpent = spentByCategory(lastRows);

  const data: BudgetRow[] = catalog.names("expense").map((name) => ({
    name,
    color: catalog.colorFor(name),
    budget: budgets[name] ?? null,
    spent: spent.get(name) ?? 0,
    lastMonth: lastSpent.get(name) ?? 0,
  }));

  // Days left in the month, today included; none for another month.
  const [y, mo, d] = todayDhaka().split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const daysLeft = month === currentMonth() ? daysInMonth - d + 1 : 0;

  const sum = (list: Map<string, number>) => [...list.values()].reduce((a, b) => a + b, 0);

  return (
    <BudgetClient
      rows={data}
      monthLabel={monthLabel(month, lang)}
      daysLeft={daysLeft}
      monthlyBudget={settings.monthlyBudget}
      totalSpent={sum(spent)}
      lastTotalSpent={sum(lastSpent)}
      salary={{ amount: settings.salaryAmount, day: settings.salaryDay }}
      settingsMissing={settings.missing}
    />
  );
}
