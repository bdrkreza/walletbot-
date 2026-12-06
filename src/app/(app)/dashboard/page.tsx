import Link from "next/link";
import { Suspense } from "react";
import MonthNav from "@/components/MonthNav";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { colorFor } from "@/lib/categories";
import { bn, currentMonth, isMonth, taka } from "@/lib/format";
import { budgetStatus } from "@/lib/budget";
import { getBudgets, getOpenDebts, getTransactions } from "@/lib/queries";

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

async function Dashboard({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();

  const [rows, debts, budgets] = await Promise.all([
    getTransactions(supabase, month),
    getOpenDebts(supabase),
    getBudgets(supabase),
  ]);

  const income = rows.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0);
  const expense = rows.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0);
  const balance = income - expense;

  const byCat = new Map<string, { total: number; color: string }>();
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    const name = r.category?.name ?? "অন্যান্য";
    const prev = byCat.get(name);
    byCat.set(name, {
      total: (prev?.total ?? 0) + r.amount,
      color: r.category?.color ?? colorFor(name),
    });
  }
  const cats = [...byCat.entries()]
    .map(([name, v]) => ({ name, ...v, pct: expense > 0 ? (v.total / expense) * 100 : 0 }))
    .sort((a, b) => b.total - a.total);

  const stops = cats.map((c, i) => {
    const from = cats.slice(0, i).reduce((s, x) => s + x.pct, 0);
    return `${c.color} ${from}% ${from + c.pct}%`;
  });
  const donut = stops.length > 0 ? `conic-gradient(${stops.join(", ")})` : "#e6eae4";

  const budgetRows = Object.entries(budgets)
    .map(([name, budget]) => {
      const spent = byCat.get(name)?.total ?? 0;
      return {
        name,
        budget,
        spent,
        color: byCat.get(name)?.color ?? colorFor(name),
        status: budgetStatus(spent, budget),
      };
    })
    .sort((a, b) => b.status.pct - a.status.pct);
  const alerts = budgetRows.filter((b) => b.status.level !== "ok");

  const toReceive = debts.filter((d) => d.direction === "lent").reduce((s, d) => s + d.amount, 0);
  const toPay = debts.filter((d) => d.direction === "borrowed").reduce((s, d) => s + d.amount, 0);

  return (
    <main className="flex flex-col gap-4 px-5 py-5">
      <MonthNav month={month} basePath="/dashboard" />

      <section className="rounded-[28px] bg-brand p-5 text-white">
        <p className="text-sm font-semibold">এই মাসের ব্যালেন্স</p>
        <p className="mt-1 text-4xl font-bold leading-tight">
          {balance < 0 ? "− " : ""}
          {taka(Math.abs(balance))}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-white/20 px-3 py-2">
            <p className="text-xs">আয়</p>
            <p className="text-lg font-bold">{taka(income)}</p>
          </div>
          <div className="rounded-2xl bg-white/20 px-3 py-2">
            <p className="text-xs">খরচ</p>
            <p className="text-lg font-bold">{taka(expense)}</p>
          </div>
        </div>
      </section>

      {alerts.length > 0 && (
        <section
          role="alert"
          className="flex flex-col gap-1.5 rounded-3xl border border-[#f3d5a8] bg-[#fff3e3] p-4 text-sm text-[#7a4a10]"
        >
          {alerts.map((a) => (
            <p key={a.name}>
              <span className="font-bold">{a.name}:</span>{" "}
              {a.status.level === "over"
                ? `বাজেট ${taka(a.spent - a.budget)} ছাড়িয়ে গেছে।`
                : `বাজেটের ${bn(Math.round(a.status.pct))}% শেষ, বাকি ${taka(a.budget - a.spent)}।`}
            </p>
          ))}
        </section>
      )}

      <section className="rounded-3xl border border-line bg-card p-5">
        <h2 className="mb-4 text-base font-semibold">ক্যাটাগরি অনুযায়ী খরচ</h2>
        {cats.length === 0 ? (
          <p className="py-6 text-center text-muted">এই মাসে কোনো খরচ নেই।</p>
        ) : (
          <>
            <div className="mb-5 flex items-center gap-5">
              <div
                className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full"
                style={{ background: donut }}
                role="img"
                aria-label="খরচের ক্যাটাগরি চার্ট"
              >
                <div className="flex h-19 w-19 flex-col items-center justify-center rounded-full bg-card">
                  <span className="text-[11px] text-muted">মোট</span>
                  <span className="text-sm font-bold">{taka(expense)}</span>
                </div>
              </div>
              <p className="text-sm text-muted">
                সবচেয়ে বেশি খরচ{" "}
                <span className="font-semibold text-foreground">{cats[0].name}</span>-এ (
                {bn(Math.round(cats[0].pct))}%)।
              </p>
            </div>
            <ul className="flex flex-col gap-4">
              {cats.map((c) => (
                <li key={c.name}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: c.color }}
                      />
                      {c.name}
                    </span>
                    <span className="font-semibold">
                      {taka(c.total)}
                      <span className="ml-1.5 text-xs font-normal text-muted">
                        {bn(Math.round(c.pct))}%
                      </span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-line">
                    <div
                      className="h-2 rounded-full"
                      style={{ width: `${c.pct}%`, background: c.color }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="rounded-3xl border border-line bg-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">বাজেট</h2>
          <Link href="/budget" className="flex min-h-11 items-center text-sm font-semibold text-brand">
            {budgetRows.length > 0 ? "পরিবর্তন" : "বাজেট সেট করুন"}
          </Link>
        </div>
        {budgetRows.length === 0 ? (
          <p className="pb-2 text-sm text-muted">
            কোনো বাজেট দেওয়া নেই। ক্যাটাগরি ধরে মাসিক সীমা দিলে এখানে কতটা খরচ হলো দেখা যাবে।
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {budgetRows.map((b) => (
              <li key={b.name}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="font-medium">{b.name}</span>
                  <span className="text-muted">
                    <span className="font-semibold" style={{ color: b.status.text }}>
                      {taka(b.spent)}
                    </span>{" "}
                    / {taka(b.budget)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-line">
                  <div
                    className="h-2 rounded-full"
                    style={{ width: `${Math.min(b.status.pct, 100)}%`, background: b.status.color }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-3xl border border-[#bfe3cf] bg-[#e6f4ec] p-4">
          <p className="text-sm text-brand">আমি পাব</p>
          <p className="text-xl font-bold text-brand">{taka(toReceive)}</p>
        </div>
        <div className="rounded-3xl border border-[#f2c6b9] bg-[#fceae5] p-4">
          <p className="text-sm text-[#a33a20]">আমি দেব</p>
          <p className="text-xl font-bold text-[#a33a20]">{taka(toPay)}</p>
        </div>
      </section>
    </main>
  );
}
