"use client";

import Link from "next/link";
import { useState } from "react";
import CatIcon from "@/components/CatIcon";
import { colorFor, slugFor } from "@/lib/categories";
import type { CategoryStat } from "@/lib/category-stats";
import { bn, money } from "@/lib/format";

const KINDS = [
  { key: "expense", label: "ব্যয়" },
  { key: "income", label: "আয়" },
] as const;
type Kind = (typeof KINDS)[number]["key"];

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";

export default function CategoriesClient({
  month,
  monthLabel,
  expense,
  income,
}: {
  /** YYYY-MM when not the current month, to keep it in links. */
  month: string | null;
  monthLabel: string;
  expense: CategoryStat[];
  income: CategoryStat[];
}) {
  const [kind, setKind] = useState<Kind>("expense");

  const stats = kind === "expense" ? expense : income;
  const active = stats.filter((s) => s.total > 0);
  const idle = stats.filter((s) => s.total === 0);
  const total = active.reduce((a, s) => a + s.total, 0);
  const kindLabel = kind === "expense" ? "ব্যয়" : "আয়";
  const href = (name: string) => `/categories/${slugFor(name)}${month ? `?m=${month}` : ""}`;

  return (
    <div className="space-y-4 px-4 pb-6 pt-3.5">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-medium text-slate-400">{monthLabel}</p>
          <h2 className="text-lg font-extrabold text-slate-900">খাতসমূহ</h2>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-0.5" role="group" aria-label="ধরন">
          {KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              aria-pressed={kind === k.key}
              onClick={() => setKind(k.key)}
              className={`rounded-lg px-3 py-1 text-[11px] font-bold transition ${
                kind === k.key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>

      <section className={`${CARD} p-5`}>
        <Donut stats={active} total={total} kindLabel={kindLabel} />
      </section>

      {active.length > 0 ? (
        <section className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
          {active.map((s) => (
            <Link key={s.name} href={href(s.name)} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50">
              <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: colorFor(s.name) }} />
              <CatIcon name={s.name} size="md" />
              <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">{s.name}</span>
              <span className="font-num text-right">
                <span className="block text-xs font-extrabold text-slate-900">{money(s.total)}</span>
                <span className="block text-[10px] text-slate-400">{Math.round(s.share)}%</span>
              </span>
            </Link>
          ))}
        </section>
      ) : (
        <p className="rounded-2xl border border-slate-200/70 bg-white p-6 text-center text-xs font-semibold text-slate-500">
          এই মাসে এখনো কোনো {kindLabel} নেই
        </p>
      )}

      {idle.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">এই মাসে লেনদেন নেই</h3>
          <div className="flex flex-wrap gap-2">
            {idle.map((s) => (
              <Link
                key={s.name}
                href={href(s.name)}
                className="flex items-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white/60 py-1.5 pl-1.5 pr-3 text-[11px] font-semibold text-slate-500 transition hover:border-emerald-300 hover:text-emerald-700"
              >
                <CatIcon name={s.name} size="sm" />
                {s.name}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** The month's split across categories, with the total in the middle. */
function Donut({ stats, total, kindLabel }: { stats: CategoryStat[]; total: number; kindLabel: string }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const gap = stats.length > 1 ? 4 : 0;
  // Where each segment starts along the ring.
  const starts = stats.map((_, i) => stats.slice(0, i).reduce((a, s) => a + (s.share / 100) * c, 0));

  return (
    <div className="relative mx-auto h-52 w-52">
      <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="90" cy="90" r={r} fill="none" stroke="#f1f5f9" strokeWidth="20" />
        {stats.map((s, i) => (
          <circle
            key={s.name}
            cx="90"
            cy="90"
            r={r}
            fill="none"
            stroke={colorFor(s.name)}
            strokeWidth="20"
            strokeDasharray={`${Math.max((s.share / 100) * c - gap, 0.01)} ${c}`}
            strokeDashoffset={-starts[i]}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[11px] font-semibold text-slate-400">মোট {kindLabel}</span>
        <span className="font-num text-xl font-extrabold text-slate-900">{money(total)}</span>
        <span className="font-num text-[10px] text-slate-400">{bn(stats.length)}টি খাত</span>
      </div>
    </div>
  );
}
