import Link from "next/link";
import { Suspense } from "react";
import DeleteButton from "@/components/DeleteButton";
import MonthNav from "@/components/MonthNav";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { colorFor } from "@/lib/categories";
import { currentMonth, dayLabel, isMonth, taka } from "@/lib/format";
import { getOpenDebts, getSettledDebts, getTransactions, type TxRow } from "@/lib/queries";
import { deleteDebt, deleteTransaction, settleDebt, unsettleDebt } from "./actions";

const FILTERS = [
  { key: "all", label: "সব" },
  { key: "expense", label: "খরচ" },
  { key: "income", label: "আয়" },
] as const;

type Params = Promise<{ m?: string; k?: string }>;

export default function EntriesPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Entries searchParams={searchParams} />
    </Suspense>
  );
}

async function Entries({ searchParams }: { searchParams: Params }) {
  const { m, k } = await searchParams;
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const month = isMonth(m) ? m : currentMonth();
  const kind = k === "expense" || k === "income" ? k : "all";

  const [all, debts, settled] = await Promise.all([
    getTransactions(supabase, month),
    getOpenDebts(supabase),
    getSettledDebts(supabase),
  ]);
  const rows = kind === "all" ? all : all.filter((r) => r.kind === kind);

  const groups = new Map<string, TxRow[]>();
  for (const r of rows) {
    const list = groups.get(r.occurred_on) ?? [];
    list.push(r);
    groups.set(r.occurred_on, list);
  }

  return (
    <main className="flex flex-col gap-4 px-5 py-5">
      <MonthNav
        month={month}
        basePath="/entries"
        extra={kind === "all" ? "" : `&k=${kind}`}
      />

      <div className="flex gap-2" role="tablist" aria-label="ফিল্টার">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`/entries?m=${month}${f.key === "all" ? "" : `&k=${f.key}`}`}
            role="tab"
            aria-selected={kind === f.key}
            className={`flex min-h-11 items-center rounded-full px-5 text-sm font-semibold ${
              kind === f.key
                ? "bg-brand text-white"
                : "border border-line bg-card text-foreground"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <p className="-mt-1 px-1 text-xs text-muted">এডিট করতে এন্ট্রির ওপর ট্যাপ করুন।</p>

      {groups.size === 0 ? (
        <p className="rounded-3xl border border-line bg-card py-10 text-center text-muted">
          এই মাসে কোনো এন্ট্রি নেই।
        </p>
      ) : (
        [...groups.entries()].map(([date, list]) => {
          const net = list.reduce((s, r) => s + (r.kind === "income" ? r.amount : -r.amount), 0);
          return (
            <section key={date}>
              <div className="mb-2 flex items-center justify-between px-1 text-sm">
                <h2 className="font-semibold">{dayLabel(date)}</h2>
                <span className="text-muted">
                  {net < 0 ? "− " : net > 0 ? "+ " : ""}
                  {taka(Math.abs(net))}
                </span>
              </div>
              <ul className="divide-y divide-line rounded-3xl border border-line bg-card px-4">
                {list.map((r) => {
                  const name = r.category?.name ?? "অন্যান্য";
                  return (
                    <li key={r.id} className="flex items-center gap-1 py-1">
                      <Link
                        href={`/entries/edit?id=${r.id}`}
                        aria-label={`${name} ${taka(r.amount)} এডিট করুন`}
                        className="flex min-h-14 min-w-0 flex-1 items-center gap-3"
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ background: r.category?.color ?? colorFor(name) }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{name}</p>
                          <p className="truncate text-xs text-muted">
                            {r.note}
                            {r.source === "voice" ? " · ভয়েস" : ""}
                          </p>
                        </div>
                        <span
                          className="font-bold"
                          style={{ color: r.kind === "income" ? "#12805a" : "#c2432b" }}
                        >
                          {r.kind === "income" ? "+" : "−"} {taka(r.amount)}
                        </span>
                      </Link>
                      <DeleteButton
                        id={r.id}
                        action={deleteTransaction}
                        label={`${name} এন্ট্রি মুছুন`}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      <section className="mt-2">
        <h2 className="mb-2 px-1 font-semibold">ধার ও পাওনা (বাকি)</h2>
        {debts.length === 0 ? (
          <p className="rounded-3xl border border-line bg-card py-6 text-center text-muted">
            কোনো বাকি নেই।
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-3xl border border-line bg-card px-4">
            {debts.map((d) => (
              <li key={d.id} className="flex items-center gap-2 py-1">
                <Link
                  href={`/entries/debt-edit?id=${d.id}`}
                  aria-label={`${d.person} ${taka(d.amount)} এডিট করুন`}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{d.person}</p>
                    <p className="truncate text-xs text-muted">
                      {d.direction === "lent" ? "আমি পাব" : "আমি দেব"} · {dayLabel(d.occurred_on)}
                    </p>
                  </div>
                  <span
                    className="font-bold"
                    style={{ color: d.direction === "lent" ? "#12805a" : "#c2432b" }}
                  >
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
            ))}
          </ul>
        )}
      </section>

      {settled.length > 0 && (
        <details className="group rounded-3xl border border-line bg-card px-4">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold">
            <span>মিটে যাওয়া ধার ({settled.length}টি)</span>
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
    </main>
  );
}
