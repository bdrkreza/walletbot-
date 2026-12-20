import PageTransition from "@/components/PageTransition";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { CATEGORY_SLUGS } from "@/lib/categories";
import { getCatalog } from "@/lib/custom-categories";
import { getLang } from "@/lib/i18n-server";
import { catOf } from "@/lib/category-stats";
import { currentMonth, isMonth, monthLabel, shiftMonth, todayDhaka } from "@/lib/format";
import { getBudgets, getTransactions } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { IncomeGate } from "@/components/PrivateIncome";
import CategoryDetailClient, { CategoryDetailRecall } from "./CategoryDetailClient";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ m?: string }>;
};

// The app's own categories are known at build time; the user's own render on request.
export function generateStaticParams() {
  return CATEGORY_SLUGS.map((slug) => ({ slug }));
}

export default function CategoryPage(props: Props) {
  return (
    <PageTransition>
      <Suspense fallback={
          <CategoryDetailRecall>
            <PageSkeleton variant="category" />
          </CategoryDetailRecall>
        }>
        <Category {...props} />
      </Suspense>
    </PageTransition>
  );
}

async function Category({ params, searchParams }: Props) {
  const [{ slug }, { m }] = await Promise.all([params, searchParams]);
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const catalog = await getCatalog();
  const name = catalog.categoryBySlug(slug);
  if (!name) notFound();
  const kind = catalog.kindOf(name);
  const month = isMonth(m) ? m : currentMonth();
  const lang = await getLang();
  const [rows, lastRows, budgets] = await Promise.all([
    getTransactions(supabase, month),
    getTransactions(supabase, shiftMonth(month, -1)),
    kind === "expense" ? getBudgets(supabase) : Promise.resolve({} as Record<string, number>),
  ]);
  const mine = (r: (typeof rows)[number]) => r.kind === kind && catOf(r) === name;

  const [y, mo] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const today = month === currentMonth() ? Number(todayDhaka().slice(8, 10)) : days;

  const detail = (
    <CategoryDetailClient
      key={month}
      name={name}
      kind={kind}
      month={month === currentMonth() ? null : month}
      monthLabel={monthLabel(month, lang)}
      rows={rows.filter(mine)}
      lastMonth={lastRows.filter(mine).reduce((a, r) => a + r.amount, 0)}
      budget={budgets[name] ?? null}
      days={days}
      today={today}
    />
  );
  // An income category is income from top to bottom: with "আয় গোপন" on it is asked for first.
  return kind === "income" ? <IncomeGate>{detail}</IncomeGate> : detail;
}
