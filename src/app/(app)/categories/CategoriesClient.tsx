"use client";

import { ArrowDownLeft, ArrowUpRight, Search, X } from "lucide-react";
import { useState } from "react";
import { CategoryTile, GroupHeader } from "@/components/CategoryPicker";
import { colorFor, groupsFor, searchCategories, slugFor, type Kind } from "@/lib/categories";
import type { CategoryStat } from "@/lib/category-stats";
import { bn, money } from "@/lib/format";

const KINDS = [
  { key: "expense", label: "ব্যয়", Icon: ArrowUpRight },
  { key: "income", label: "আয়", Icon: ArrowDownLeft },
] as const;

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
  const [query, setQuery] = useState("");

  const stats = kind === "expense" ? expense : income;
  const byName = new Map(stats.map((s) => [s.name, s]));
  const active = stats.filter((s) => s.total > 0);
  const total = active.reduce((a, s) => a + s.total, 0);
  const kindLabel = kind === "expense" ? "ব্যয়" : "আয়";
  const href = (name: string) => `/categories/${slugFor(name)}${month ? `?m=${month}` : ""}`;

  // While searching, only categories that match by name or by one of their types.
  const matches = query ? new Set(searchCategories(query, kind).map((h) => h.category.name)) : null;
  const groups = groupsFor(kind)
    .map((g) => ({ ...g, categories: g.categories.filter((c) => !matches || matches.has(c.name)) }))
    .filter((g) => g.categories.length > 0);

  return (
    <div className="space-y-4 px-4 pb-6 pt-3.5">
      <div>
        <p className="text-[11px] font-medium text-slate-400">{monthLabel}</p>
        <h2 className="text-lg font-extrabold text-slate-900">খাতসমূহ</h2>
        <p className="text-[11px] text-slate-500">খাতে ট্যাপ করে তার ধরন ও লেনদেন দেখুন</p>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200/80 bg-white p-1" role="group" aria-label="ধরন">
        {KINDS.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={kind === key}
            onClick={() => setKind(key)}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition ${
              kind === key ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      <section className={`${CARD} p-5`}>
        <Donut stats={active} total={total} kindLabel={kindLabel} />
      </section>

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="খাত খুঁজুন"
          placeholder="খুঁজুন, যেমন: bazar, uber, ওষুধ"
          className="w-full rounded-2xl border border-slate-200/90 bg-white py-3 pl-10 pr-9 text-sm transition focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="খোঁজা মুছুন"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {groups.length === 0 && (
        <p className="rounded-2xl border border-slate-200/70 bg-white p-6 text-center text-xs font-semibold text-slate-500">
          কিছু পাওয়া যায়নি
        </p>
      )}

      {groups.map((g) => {
        const groupTotal = g.categories.reduce((a, c) => a + (byName.get(c.name)?.total ?? 0), 0);
        return (
          <section key={g.id} className={`${CARD} px-2 pb-3 pt-3.5`}>
            <div className="px-2">
              <GroupHeader
                group={g}
                aside={
                  <span className="font-num rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {groupTotal > 0 ? money(groupTotal) : bn(g.categories.length)}
                  </span>
                }
              />
            </div>
            <div className="grid grid-cols-4 gap-x-1 gap-y-3">
              {g.categories.map((c) => {
                const s = byName.get(c.name);
                const spent = s && s.total > 0;
                return (
                  <CategoryTile
                    key={c.name}
                    name={c.name}
                    href={href(c.name)}
                    dim={!spent}
                    label={`${c.name}: ${spent ? money(s.total) : "এই মাসে লেনদেন নেই"}`}
                    line={
                      spent ? <span className="font-bold text-slate-700">{money(s.total)}</span> : `${bn(c.subs.length)}টি ধরন`
                    }
                  />
                );
              })}
            </div>
          </section>
        );
      })}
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
    <div className="flex items-center gap-4">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="90" cy="90" r={r} fill="none" stroke="#f1f5f9" strokeWidth="22" />
          {stats.map((s, i) => (
            <circle
              key={s.name}
              cx="90"
              cy="90"
              r={r}
              fill="none"
              stroke={colorFor(s.name)}
              strokeWidth="22"
              strokeDasharray={`${Math.max((s.share / 100) * c - gap, 0.01)} ${c}`}
              strokeDashoffset={-starts[i]}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] font-semibold text-slate-400">মোট {kindLabel}</span>
          <span className="font-num text-base font-extrabold text-slate-900">{money(total)}</span>
        </div>
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        {stats.length === 0 && <p className="text-xs text-slate-400">এই মাসে এখনো কোনো {kindLabel} নেই</p>}
        {stats.slice(0, 5).map((s) => (
          <div key={s.name} className="flex items-center gap-2 text-[11px]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorFor(s.name) }} />
            <span className="min-w-0 flex-1 truncate text-slate-600">{s.name}</span>
            <span className="font-num font-bold text-slate-900">{Math.round(s.share)}%</span>
          </div>
        ))}
        {stats.length > 5 && <p className="font-num text-[10px] text-slate-400">+ আরও {bn(stats.length - 5)}টি খাত</p>}
      </div>
    </div>
  );
}
