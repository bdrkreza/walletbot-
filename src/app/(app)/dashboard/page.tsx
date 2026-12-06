import { Suspense } from "react";
import MonthNav from "@/components/MonthNav";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { colorFor } from "@/lib/categories";
import { currentMonth, isMonth, monthLabel, shiftMonth, todayDhaka } from "@/lib/format";
import { budgetStatus } from "@/lib/budget";
import { getBudgets, getOpenDebts, getSettings, getTransactions, type TxRow } from "@/lib/queries";
import DashboardTabs, { type DashData } from "./DashboardTabs";

/** Large fixed monthly costs are left out of the daily chart so ordinary days stay readable. */
const FIXED_CATEGORIES = ["বাসা ভাড়া"];

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

const catName = (r: TxRow) => r.category?.name ?? "অন্যান্য";
const day = (r: TxRow) => Number(r.occurred_on.slice(8, 10));

function expenseByCategory(rows: TxRow[]) {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (r.kind === "expense") out.set(catName(r), (out.get(catName(r)) ?? 0) + r.amount);
  }
  return out;
}

const sum = (rows: TxRow[], kind: TxRow["kind"]) =>
  rows.filter((r) => r.kind === kind).reduce((s, r) => s + r.amount, 0);

async function Dashboard({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const prevMonth = shiftMonth(month, -1);

  const [rows, prevAll, debts, budgets, settings] = await Promise.all([
    getTransactions(supabase, month),
    getTransactions(supabase, prevMonth),
    getOpenDebts(supabase),
    getBudgets(supabase),
    getSettings(supabase),
  ]);

  const isCurrent = month === currentMonth();
  const [y, mo] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const today = isCurrent ? Number(todayDhaka().slice(8, 10)) : daysInMonth;

  // Compare like with like: in the current month, only the same days of last month.
  const prevRows = isCurrent ? prevAll.filter((r) => day(r) <= today) : prevAll;

  const income = sum(rows, "income");
  const expense = sum(rows, "expense");
  const byCat = expenseByCategory(rows);
  const prevByCat = expenseByCategory(prevRows);

  const names = new Set([...byCat.keys(), ...prevByCat.keys()]);
  const categories = [...names]
    .map((name) => ({
      name,
      color: colorFor(name),
      total: byCat.get(name) ?? 0,
      prev: prevByCat.get(name) ?? 0,
    }))
    .sort((a, b) => b.total - a.total || b.prev - a.prev);

  const daily = Array.from({ length: daysInMonth }, () => 0);
  let fixedTotal = 0;
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    if (FIXED_CATEGORIES.includes(catName(r))) fixedTotal += r.amount;
    else daily[day(r) - 1] += r.amount;
  }

  const budgetRows = Object.entries(budgets)
    .map(([name, budget]) => {
      const spent = byCat.get(name) ?? 0;
      const s = budgetStatus(spent, budget);
      return { name, budget, spent, pct: s.pct, level: s.level };
    })
    .sort((a, b) => b.pct - a.pct);

  const debtMap = new Map<string, { person: string; direction: "lent" | "borrowed"; amount: number }>();
  for (const d of debts) {
    const key = `${d.direction}:${d.person}`;
    const prev = debtMap.get(key);
    debtMap.set(key, { person: d.person, direction: d.direction, amount: (prev?.amount ?? 0) + d.amount });
  }

  const latest = rows
    .filter((r) => r.kind === "expense")
    .slice(0, 5)
    .map((r) => ({
      id: r.id,
      category: catName(r),
      color: colorFor(catName(r)),
      note: r.note,
      date: r.occurred_on,
      amount: r.amount,
    }));

  const data: DashData = {
    month,
    isCurrent,
    today,
    daysInMonth,
    daysLeft: isCurrent ? daysInMonth - today + 1 : 0,
    income,
    expense,
    prevIncome: sum(prevRows, "income"),
    prevExpense: sum(prevRows, "expense"),
    compareLabel: isCurrent
      ? `${monthLabel(month)} ১–${today.toLocaleString("bn-BD")} বনাম ${monthLabel(prevMonth)}-এর একই দিনগুলো`
      : `${monthLabel(month)} বনাম ${monthLabel(prevMonth)}`,
    categories,
    daily,
    fixedTotal,
    fixedNames: FIXED_CATEGORIES,
    budgets: budgetRows,
    totalBudget: settings.monthlyBudget
      ? (() => {
          const st = budgetStatus(expense, settings.monthlyBudget);
          return { budget: settings.monthlyBudget, spent: expense, pct: st.pct, level: st.level };
        })()
      : null,
    debts: [...debtMap.values()].sort((a, b) => b.amount - a.amount),
    latest,
  };

  return (
    <main className="flex flex-col gap-3 px-4 py-5">
      <MonthNav month={month} basePath="/dashboard" />
      <DashboardTabs data={data} />
    </main>
  );
}
