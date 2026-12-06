import Link from "next/link";
import { Suspense } from "react";
import DeleteButton from "@/components/DeleteButton";
import MonthNav from "@/components/MonthNav";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { bn, currentMonth, dayLabel, isMonth, taka } from "@/lib/format";
import { getOpenDebts, getSettledDebts, getTransactions, type DebtRow } from "@/lib/queries";
import { deleteDebt, settleDebt, unsettleDebt } from "./actions";
import TxList from "./TxList";

type Params = Promise<{ m?: string; t?: string }>;

export default function EntriesPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Entries searchParams={searchParams} />
    </Suspense>
  );
}

async function Entries({ searchParams }: { searchParams: Params }) {
  const { m, t } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const tab = t === "debts" ? "debts" : "tx";

  return (
    <main className="flex flex-col gap-3 px-4 py-5">
      <div
        role="tablist"
        aria-label="এন্ট্রির ধরন"
        className="grid grid-cols-2 rounded-full bg-line/70 p-1"
      >
        {(
          [
            { key: "tx", label: "লেনদেন", href: `/entries?m=${month}` },
            { key: "debts", label: "ধার ও পাওনা", href: `/entries?m=${month}&t=debts` },
          ] as const
        ).map((x) => (
          <Link
            key={x.key}
            href={x.href}
            role="tab"
            aria-selected={tab === x.key}
            className={`flex min-h-11 items-center justify-center rounded-full text-[15px] ${
              tab === x.key ? "bg-card font-bold shadow-sm" : "font-semibold text-muted"
            }`}
          >
            {x.label}
          </Link>
        ))}
      </div>

      {tab === "tx" ? (
        <Transactions supabase={supabase} month={month} />
      ) : (
        <Debts supabase={supabase} />
      )}
    </main>
  );
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function Transactions({ supabase, month }: { supabase: Supabase; month: string }) {
  const rows = await getTransactions(supabase, month);
  const dayLabels = Object.fromEntries(
    [...new Set(rows.map((r) => r.occurred_on))].map((d) => [d, dayLabel(d)]),
  );

  return (
    <>
      <MonthNav month={month} basePath="/entries" />
      <TxList key={month} rows={rows} dayLabels={dayLabels} />
    </>
  );
}

const sumOf = (list: DebtRow[]) => list.reduce((s, d) => s + d.amount, 0);
const people = (list: DebtRow[]) => new Set(list.map((d) => d.person)).size;

async function Debts({ supabase }: { supabase: Supabase }) {
  const [debts, settled] = await Promise.all([getOpenDebts(supabase), getSettledDebts(supabase)]);
  const lent = debts.filter((d) => d.direction === "lent");
  const borrowed = debts.filter((d) => d.direction === "borrowed");

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-[#e9f5ee] px-4 py-3 text-[#0d6446]">
          <p className="text-sm">আমি পাব</p>
          <p className="text-2xl font-bold">{taka(sumOf(lent))}</p>
          <p className="text-xs">{lent.length ? `${bn(people(lent))} জনের কাছে` : "কেউ নেই"}</p>
        </div>
        <div className="rounded-2xl bg-[#fbece7] px-4 py-3 text-[#a33a20]">
          <p className="text-sm">আমি দেব</p>
          <p className="text-2xl font-bold">{taka(sumOf(borrowed))}</p>
          <p className="text-xs">{borrowed.length ? `${bn(people(borrowed))} জনকে` : "কাউকে না"}</p>
        </div>
      </div>

      <section>
        <h2 className="mb-1.5 px-1 font-bold">বাকি আছে</h2>
        {debts.length === 0 ? (
          <p className="rounded-3xl border border-line bg-card py-8 text-center text-muted">
            কোনো বাকি নেই।
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-3xl border border-line bg-card px-3">
            {debts.map((d) => {
              const isLent = d.direction === "lent";
              return (
                <li key={d.id} className="flex items-center gap-2 py-2">
                  <Link
                    href={`/entries/debt-edit?id=${d.id}`}
                    aria-label={`${d.person} ${taka(d.amount)} এডিট করুন`}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5"
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold ${
                        isLent ? "bg-[#e6f4ec] text-[#0d6446]" : "bg-[#fceae5] text-[#a33a20]"
                      }`}
                      aria-hidden="true"
                    >
                      {[...d.person][0]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{d.person}</p>
                      <p className="truncate text-xs text-muted">
                        {isLent ? "আমাকে দেবে" : "আমি দেব"} · {dayLabel(d.occurred_on)}
                        {d.note ? ` · ${d.note}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 font-bold ${isLent ? "text-[#0d6446]" : "text-[#a33a20]"}`}>
                      {taka(d.amount)}
                    </span>
                  </Link>
                  <form action={settleDebt}>
                    <input type="hidden" name="id" value={d.id} />
                    <button className="min-h-11 rounded-full border border-line px-3 text-xs font-semibold">
                      মিটেছে
                    </button>
                  </form>
                  <DeleteButton id={d.id} action={deleteDebt} label={`${d.person}-এর ধার মুছুন`} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {settled.length > 0 && (
        <details className="group rounded-3xl border border-line bg-card px-4">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold">
            <span>মিটে যাওয়া ধার ({bn(settled.length)}টি)</span>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="text-muted transition-transform group-open:rotate-180"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </summary>
          <ul className="divide-y divide-line border-t border-line">
            {settled.map((d) => (
              <li key={d.id} className="flex items-center gap-2 py-1">
                <div className="min-w-0 flex-1 py-2">
                  <p className="truncate font-semibold text-muted line-through">{d.person}</p>
                  <p className="truncate text-xs text-muted">
                    {d.direction === "lent" ? "আমি পেয়েছি" : "আমি দিয়েছি"} · {taka(d.amount)} ·{" "}
                    {dayLabel(d.occurred_on)}
                  </p>
                </div>
                <form action={unsettleDebt}>
                  <input type="hidden" name="id" value={d.id} />
                  <button className="min-h-11 rounded-full border border-line px-3 text-xs font-semibold">
                    আবার চালু করুন
                  </button>
                </form>
                <DeleteButton id={d.id} action={deleteDebt} label={`${d.person}-এর ধার মুছুন`} />
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="rounded-2xl bg-[#eef6f1] px-3 py-2.5 text-sm text-[#0d6446]">
        নতুন ধার চ্যাটে বলেই যোগ করা যায়, যেমন: &quot;সাকিবকে ২০০০ টাকা ধার দিলাম&quot;।
      </p>
    </>
  );
}
