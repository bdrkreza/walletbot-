"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import DeleteButton from "@/components/DeleteButton";
import { colorFor } from "@/lib/categories";
import { bn, taka } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { deleteTransaction } from "./actions";

const FILTERS = [
  { key: "all", label: "সব" },
  { key: "expense", label: "খরচ" },
  { key: "income", label: "আয়" },
] as const;

type Kind = (typeof FILTERS)[number]["key"];

const catName = (r: TxRow) => r.category?.name ?? "অন্যান্য";

export default function TxList({
  rows,
  dayLabels,
}: {
  rows: TxRow[];
  /** Day headings, worked out on the server so they match "today" there. */
  dayLabels: Record<string, string>;
}) {
  const [kind, setKind] = useState<Kind>("all");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (kind === "all" || r.kind === kind) &&
          (!q || catName(r).toLowerCase().includes(q) || (r.note ?? "").toLowerCase().includes(q)),
      ),
    [rows, kind, q],
  );

  const groups = useMemo(() => {
    const map = new Map<string, TxRow[]>();
    for (const r of shown) map.set(r.occurred_on, [...(map.get(r.occurred_on) ?? []), r]);
    return [...map.entries()];
  }, [shown]);

  const totals = (k: TxRow["kind"]) => {
    const list = shown.filter((r) => r.kind === k);
    return { count: list.length, sum: list.reduce((s, r) => s + r.amount, 0) };
  };
  const expense = totals("expense");
  const income = totals("income");

  return (
    <>
      <label className="flex min-h-12 items-center gap-2 rounded-full border border-line bg-card px-4 text-muted focus-within:border-brand">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="নোট বা ক্যাটাগরি খুঁজুন"
          aria-label="নোট বা ক্যাটাগরি খুঁজুন"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="খোঁজা মুছুন"
            className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full hover:bg-line"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </label>

      <div className="flex gap-2" role="group" aria-label="ফিল্টার">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={kind === f.key}
            onClick={() => setKind(f.key)}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold ${
              kind === f.key ? "bg-brand text-white" : "border border-line bg-card text-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl border border-line bg-card px-3 py-2">
          <p className="text-xs text-muted">খরচ · {bn(expense.count)}টি</p>
          <p className="text-lg font-bold">{taka(expense.sum)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-card px-3 py-2">
          <p className="text-xs text-muted">আয় · {bn(income.count)}টি</p>
          <p className="text-lg font-bold text-brand">{taka(income.sum)}</p>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-3xl border border-line bg-card py-10 text-center text-muted">
          {q ? `"${query.trim()}" দিয়ে কিছু পাওয়া যায়নি।` : "এই মাসে কোনো এন্ট্রি নেই।"}
        </p>
      ) : (
        <>
          <p className="-mt-1 px-1 text-xs text-muted">এডিট করতে এন্ট্রির ওপর ট্যাপ করুন।</p>
          {groups.map(([date, list]) => {
            const net = list.reduce((s, r) => s + (r.kind === "income" ? r.amount : -r.amount), 0);
            return (
              <section key={date}>
                <div className="mb-1.5 flex items-center justify-between px-1 text-sm">
                  <h2 className="font-bold">{dayLabels[date] ?? date}</h2>
                  <span className="text-muted">
                    {net < 0 ? "− " : net > 0 ? "+ " : ""}
                    {taka(Math.abs(net))}
                  </span>
                </div>
                <ul className="divide-y divide-line rounded-3xl border border-line bg-card px-3">
                  {list.map((r) => {
                    const name = catName(r);
                    const color = r.category?.color ?? colorFor(name);
                    return (
                      <li key={r.id} className="flex items-center gap-1">
                        <Link
                          href={`/entries/edit?id=${r.id}`}
                          aria-label={`${name} ${taka(r.amount)} এডিট করুন`}
                          className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2"
                        >
                          <span
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                            style={{ background: `${color}22` }}
                          >
                            <span className="h-3 w-3 rounded" style={{ background: color }} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">{name}</p>
                            <p className="flex items-center gap-1 truncate text-xs text-muted">
                              <span className="truncate">{r.note}</span>
                              {r.source === "voice" && (
                                <span className="inline-flex shrink-0 items-center gap-0.5">
                                  {r.note ? "·" : ""}
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                                    <rect x="9" y="3" width="6" height="12" rx="3" />
                                    <path d="M5 11a7 7 0 0014 0M12 18v3" />
                                  </svg>
                                  ভয়েস
                                </span>
                              )}
                            </p>
                          </div>
                          <span className={`shrink-0 font-bold ${r.kind === "income" ? "text-brand" : ""}`}>
                            {r.kind === "income" ? "+" : "−"} {taka(r.amount)}
                          </span>
                        </Link>
                        <DeleteButton id={r.id} action={deleteTransaction} label={`${name} এন্ট্রি মুছুন`} />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </>
  );
}
