"use client";

import { ArrowDownRight, ArrowLeft, ArrowUpRight, CalendarDays, Hash, Pencil, Receipt, Target } from "lucide-react";
import Link from "next/link";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { change } from "@/lib/category-stats";
import { bn, money, shortDate } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { walletMeta } from "@/lib/wallets";

export default function CategoryDetailClient({
  name,
  kind,
  month,
  monthLabel,
  rows,
  lastMonth,
  budget,
  days,
  today,
}: {
  name: string;
  kind: "expense" | "income";
  month: string | null;
  monthLabel: string;
  rows: TxRow[];
  lastMonth: number;
  budget: number | null;
  /** Days in the month, and how many of them have passed (all, for a past month). */
  days: number;
  today: number;
}) {
  const { openEntry } = useAppUI();
  const catalog = useCatalog();
  const color = catalog.colorFor(name);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const diff = change(total, lastMonth);
  const isExpense = kind === "expense";

  // Daily totals for the bar chart.
  const daily = Array.from({ length: days }, () => 0);
  for (const r of rows) daily[Number(r.occurred_on.slice(8, 10)) - 1] += r.amount;
  const peak = Math.max(...daily, 1);

  // Totals per type; entries without one share a "সাধারণ" row.
  const byType = new Map<string | null, { total: number; count: number }>();
  for (const r of rows) {
    const key = catalog.subName(name, r.sub) ? r.sub : null;
    const cur = byType.get(key) ?? { total: 0, count: 0 };
    cur.total += r.amount;
    cur.count += 1;
    byType.set(key, cur);
  }
  const types = [...byType.entries()].sort((a, b) => b[1].total - a[1].total);
  const unused = catalog.subsOf(name).filter((s) => !byType.has(s.id));

  const pct = budget ? (total / budget) * 100 : null;
  const back = `/categories${month ? `?m=${month}` : ""}`;

  return (
    <div className="space-y-4 px-4 pb-6 pt-3.5">
      <Link href={back} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> সব খাত
      </Link>

      {/* Hero */}
      <section
        className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg"
        style={{ background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 55%, #0f172a))` }}
      >
        <span className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10" />
        <span className="pointer-events-none absolute -bottom-12 right-10 h-28 w-28 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3">
          <span className="rounded-2xl bg-white p-0.5">
            <CatIcon name={name} size="lg" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold leading-tight">{name}</h2>
            <p className="text-[11px] text-white/75">
              {monthLabel} · {isExpense ? "ব্যয়" : "আয়"}
            </p>
          </div>
        </div>
        <p className="font-num relative mt-4 text-3xl font-extrabold">{money(total)}</p>
        {diff !== null && (
          <p className="font-num relative mt-1 flex items-center gap-1 text-[11px] text-white/85">
            {diff >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            গত মাসের ({money(lastMonth)}) চেয়ে {Math.abs(Math.round(diff))}% {diff >= 0 ? "বেশি" : "কম"}
          </p>
        )}
        {pct !== null && budget !== null && (
          <div className="relative mt-4">
            <div className="h-2 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
            <p className="font-num mt-1.5 flex justify-between text-[11px] text-white/85">
              <span>বাজেটের {Math.round(pct)}%</span>
              <span>
                {total <= budget ? `বাকি ${money(budget - total)}` : `${money(total - budget)} বেশি`} / {money(budget)}
              </span>
            </p>
          </div>
        )}
      </section>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-2">
        <Stat icon={Hash} label="লেনদেন" value={`${bn(rows.length)}টি`} />
        <Stat icon={Receipt} label="গড়" value={money(rows.length ? total / rows.length : 0)} />
        <Stat icon={CalendarDays} label="দৈনিক গড়" value={money(today ? total / today : 0)} />
      </div>

      {!budget && isExpense && (
        <Link
          href="/budget"
          className="flex items-center gap-2.5 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/60 p-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50"
        >
          <Target className="h-4 w-4" /> এই খাতে মাসিক বাজেট ঠিক করুন
        </Link>
      )}

      {/* Daily bars */}
      <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
        <h3 className="mb-3 text-xs font-bold text-slate-800">দিনভিত্তিক {isExpense ? "খরচ" : "আয়"}</h3>
        <div className="flex h-24 items-end gap-0.75" role="img" aria-label="দিনভিত্তিক চার্ট">
          {daily.map((v, i) => (
            <div key={i} className="group relative flex h-full flex-1 items-end">
              <div
                className="w-full rounded-t-sm transition-opacity group-hover:opacity-80"
                style={{
                  height: v ? `${Math.max((v / peak) * 100, 6)}%` : "3px",
                  background: v ? color : i < today ? "#e2e8f0" : "#f1f5f9",
                }}
                title={v ? `${i + 1} তারিখ: ${money(v)}` : undefined}
              />
            </div>
          ))}
        </div>
        <div className="font-num mt-1.5 flex justify-between text-[10px] text-slate-400">
          <span>১</span>
          <span>{bn(Math.ceil(days / 2))}</span>
          <span>{bn(days)}</span>
        </div>
      </section>

      {/* By type */}
      {catalog.subsOf(name).length > 0 && (
        <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
          <h3 className="mb-3 text-xs font-bold text-slate-800">ধরন অনুযায়ী</h3>
          {types.length > 0 && (
            <div className="space-y-3">
              {types.map(([id, s]) => (
                <div key={id ?? "none"}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-slate-700">
                      {catalog.subName(name, id) ?? "সাধারণ"} <span className="font-num text-[10px] font-normal text-slate-400">×{bn(s.count)}</span>
                    </span>
                    <span className="font-num shrink-0 font-bold text-slate-900">
                      {money(s.total)} <span className="text-[10px] font-normal text-slate-400">{Math.round((s.total / total) * 100)}%</span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${(s.total / total) * 100}%`, background: color }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {unused.length > 0 && (
            <div className={types.length > 0 ? "mt-3.5 border-t border-slate-100 pt-3" : ""}>
              <p className="mb-1.5 text-[10px] font-semibold text-slate-400">এই মাসে {isExpense ? "খরচ" : "আয়"} হয়নি</p>
              <div className="flex flex-wrap gap-1.5">
                {unused.map((s) => (
                  <span key={s.id} className="rounded-full border border-dashed border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                    {s.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Transactions */}
      <section className="space-y-2">
        <h3 className="text-sm font-bold text-slate-900">লেনদেন</h3>
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/70 bg-white p-8 text-center">
            <Receipt className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="text-xs font-bold text-slate-700">এই মাসে এই খাতে কোনো লেনদেন নেই</p>
          </div>
        ) : (
          rows.map((r) => {
            const w = walletMeta(r.wallet);
            return (
              <button
                key={r.id}
                type="button"
                onClick={() =>
                  openEntry(r.kind, {
                    id: r.id,
                    kind: r.kind,
                    amount: r.amount,
                    category: name,
                    sub: r.sub,
                    wallet: r.wallet,
                    date: r.occurred_on,
                    note: r.note ?? "",
                  })
                }
                className="card-shadow group flex w-full items-center gap-3 rounded-2xl border border-slate-900/6 bg-white p-3 text-left transition hover:-translate-y-px"
              >
                <div className="font-num flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-2xl bg-slate-100 leading-none text-slate-700">
                  <span className="text-sm font-extrabold">{Number(r.occurred_on.slice(8, 10))}</span>
                  <span className="text-[9px] font-semibold text-slate-400">{shortDate(r.occurred_on).split(" ")[1]}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-slate-900">{r.note || name}</p>
                  <span className="mt-0.5 flex items-center gap-1.5">
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${w.badge}`}>{w.label}</span>
                    {catalog.subName(name, r.sub) && <span className="truncate text-[10px] text-slate-400">{catalog.subName(name, r.sub)}</span>}
                  </span>
                </div>
                <span className={`font-num shrink-0 text-xs font-extrabold ${isExpense ? "text-rose-600" : "text-emerald-600"}`}>
                  {isExpense ? "-" : "+"}
                  {money(r.amount)}
                </span>
                <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-blue-600" aria-hidden="true" />
              </button>
            );
          })
        )}
      </section>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Hash; label: string; value: string }) {
  return (
    <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-2.5">
      <Icon className="h-3.5 w-3.5 text-slate-400" />
      <p className="mt-1.5 text-[10px] font-semibold text-slate-500">{label}</p>
      <p className="font-num truncate text-xs font-extrabold text-slate-900">{value}</p>
    </div>
  );
}
