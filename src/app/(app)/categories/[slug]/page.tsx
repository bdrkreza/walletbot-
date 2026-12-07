import { notFound } from "next/navigation";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { CATEGORY_SLUGS, categoryBySlug, kindOf } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { currentMonth, isMonth, monthLabel, shiftMonth, todayDhaka } from "@/lib/format";
import { getBudgets, getTransactions } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import CategoryDetailClient from "./CategoryDetailClient";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ m?: string }>;
};

// Every category has a known slug, so each path is known at build time.
export function generateStaticParams() {
  return CATEGORY_SLUGS.map((slug) => ({ slug }));
}

export default function CategoryPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Category {...props} />
    </Suspense>
  );
}

async function Category({ params, searchParams }: Props) {
  const [{ slug }, { m }] = await Promise.all([params, searchParams]);
  const name = categoryBySlug(slug);
  if (!name) notFound();
  const kind = kindOf(name);

  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const [rows, lastRows, budgets] = await Promise.all([
    getTransactions(supabase, month),
    getTransactions(supabase, shiftMonth(month, -1)),
    kind === "expense" ? getBudgets(supabase) : Promise.resolve({} as Record<string, number>),
  ]);
  const mine = (r: (typeof rows)[number]) => r.kind === kind && catOf(r) === name;

  const [y, mo] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const today = month === currentMonth() ? Number(todayDhaka().slice(8, 10)) : days;

  return (
    <CategoryDetailClient
      key={month}
      name={name}
      kind={kind}
      month={month === currentMonth() ? null : month}
      monthLabel={monthLabel(month)}
      rows={rows.filter(mine)}
      lastMonth={lastRows.filter(mine).reduce((a, r) => a + r.amount, 0)}
      budget={budgets[name] ?? null}
      days={days}
      today={today}
    />
  );
}
