"use client";

import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAppUI } from "@/components/AppUI";
import { useCatalog } from "@/components/CatalogProvider";
import CategoryForm from "@/components/CategoryForm";
import CatIcon, { IconByName } from "@/components/CatIcon";
import { NewCategoryTile } from "@/components/CategoryPicker";
import type { Kind } from "@/lib/categories";
import type { CategoryStat } from "@/lib/category-stats";
import type { TxRow } from "@/lib/queries";
import { bn, money, shiftMonth } from "@/lib/format";
import CategoryModal from "./CategoryModal";

const KINDS = [
  { key: "expense", label: "ব্যয়" },
  { key: "income", label: "আয়" },
] as const;

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";

/** How many of the busiest categories get the deepest colour. */
const TOP = 3;

type Heat = "top" | "some" | "none";

export default function CategoriesClient({
  ym,
  current,
  monthLabel,
  expense,
  income,
  recent,
}: {
  /** The month shown, YYYY-MM. */
  ym: string;
  /** This month, YYYY-MM: there is no going past it. */
  current: string;
  monthLabel: string;
  expense: CategoryStat[];
  income: CategoryStat[];
  /** Latest transactions per category, keyed "kind:name". */
  recent: Record<string, TxRow[]>;
}) {
  const catalog = useCatalog();
  const { toast } = useAppUI();
  const [kind, setKind] = useState<Kind>("expense");
  const [query, setQuery] = useState("");
  const [making, setMaking] = useState(false);
  // The category whose pop-up is open.
  const [open, setOpen] = useState<string | null>(null);

  const stats = kind === "expense" ? expense : income;
  const byName = new Map(stats.map((s) => [s.name, s]));
  const totalOf = (name: string) => byName.get(name)?.total ?? 0;
  const total = stats.reduce((a, s) => a + s.total, 0);
  const activeCount = stats.filter((s) => s.total > 0).length;
  const kindLabel = kind === "expense" ? "ব্যয়" : "আয়";
  const isCurrent = ym >= current;
  const month = ym === current ? null : ym;
  const href = (name: string) => `/categories/${catalog.slugFor(name)}${month ? `?m=${month}` : ""}`;
  const monthHref = (m: string) => (m === current ? "/categories" : `/categories?m=${m}`);

  // Every category of the kind, busiest first; the rest keep their usual order.
  const all = catalog
    .groupsFor(kind)
    .flatMap((g) => g.categories)
    .map((c, i) => ({ c, i, total: totalOf(c.name) }))
    .sort((a, b) => b.total - a.total || a.i - b.i);
  const top = new Set(all.filter((x) => x.total > 0).slice(0, TOP).map((x) => x.c.name));
  const heatOf = (name: string, t: number): Heat => (t <= 0 ? "none" : top.has(name) ? "top" : "some");

  // While searching, only categories that match by name or by one of their types.
  const matches = query ? new Set(catalog.searchCategories(query, kind).map((h) => h.category.name)) : null;
  const shown = matches ? all.filter((x) => matches.has(x.c.name)) : all;

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-slate-900">খাতসমূহ</h2>
          <p className="text-[11px] text-slate-500">
            মোট {kindLabel} <span className="font-num font-semibold text-slate-700">{money(total)}</span> ·{" "}
            {activeCount ? (
              <>
                <span className="font-num">{bn(activeCount)}</span>টি খাতে
              </>
            ) : (
              "এখনো কিছু নেই"
            )}
          </p>
        </div>
        <div className="flex shrink-0 rounded-xl bg-slate-200/60 p-0.75" role="group" aria-label="ধরন">
          {KINDS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={kind === key}
              onClick={() => setKind(key)}
              className={`rounded-[10px] px-3.5 py-1.5 text-xs transition ${
                kind === key ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <nav aria-label="মাস" className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-1">
        <Link
          href={monthHref(shiftMonth(ym, -1))}
          aria-label="আগের মাস"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 text-slate-700 transition hover:bg-slate-100"
        >
          <ChevronLeft className="h-4.5 w-4.5" />
        </Link>
        <span className="text-sm font-bold text-slate-900">{monthLabel}</span>
        {isCurrent ? (
          <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300">
            <ChevronRight className="h-4.5 w-4.5" />
          </span>
        ) : (
          <Link
            href={monthHref(shiftMonth(ym, 1))}
            aria-label="পরের মাস"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 text-slate-700 transition hover:bg-slate-100"
          >
            <ChevronRight className="h-4.5 w-4.5" />
          </Link>
        )}
      </nav>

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

      <section className={`${CARD} px-2 pb-4 pt-3.5`}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-3.5">
          <h3 className="text-[13px] font-bold text-slate-900">
            সব খাত <span className="font-num font-semibold text-slate-400">· {bn(shown.length)}</span>
          </h3>
          <div className="flex items-center gap-2.5 text-[10px] text-slate-600" aria-label="রঙের মানে">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              বেশি
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-50 ring-[1.5px] ring-inset ring-emerald-600" />
              কম
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              নেই
            </span>
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs font-semibold text-slate-500">কিছু পাওয়া যায়নি</p>
        ) : (
          <div className="grid grid-cols-4 gap-x-1 gap-y-3.5">
            {shown.map(({ c, total: t }) => (
              <HeatTile
                key={c.name}
                name={c.name}
                heat={heatOf(c.name, t)}
                mine={!!c.customId}
                onOpen={() => setOpen(c.name)}
                amount={t}
              />
            ))}
            {!query && <NewCategoryTile onClick={() => setMaking(true)} />}
          </div>
        )}
      </section>

      {catalog.custom.length > 0 && (
        <Link
          href="/categories/mine"
          className="flex items-center justify-between rounded-2xl bg-violet-50 px-4 py-3 text-[13px] font-semibold text-violet-800 transition hover:bg-violet-100"
        >
          <span>
            নিজের বানানো খাত: <span className="font-num">{bn(catalog.custom.length)}</span>টি
          </span>
          <ChevronRight className="h-4.5 w-4.5" />
        </Link>
      )}

      {open && (
        <CategoryModal
          name={open}
          kind={kind}
          stat={byName.get(open)}
          kindTotal={total}
          recent={recent[`${kind}:${open}`] ?? []}
          monthLabel={monthLabel}
          href={href(open)}
          onClose={() => setOpen(null)}
        />
      )}

      {making && (
        <CategoryForm
          kind={kind}
          onClose={() => setMaking(false)}
          onSaved={(_, message) => {
            setMaking(false);
            toast(message);
          }}
        />
      )}
    </div>
  );
}

/** One category: the deeper its colour, the more went through it this month. */
function HeatTile({
  name,
  heat,
  mine,
  onOpen,
  amount,
}: {
  name: string;
  heat: Heat;
  mine: boolean;
  onOpen: () => void;
  amount: number;
}) {
  const catalog = useCatalog();
  const color = catalog.colorFor(name);
  const icon = catalog.styleFor(name).icon;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${name}: ${amount > 0 ? money(amount) : "এই মাসে লেনদেন নেই"}`}
      className="group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-1 text-center"
    >
      <span className="relative p-0.5 transition group-hover:scale-105 group-active:scale-95">
        {heat === "top" ? (
          <span className="flex h-13 w-13 items-center justify-center rounded-full text-white" style={{ background: color }}>
            <IconByName icon={icon} className="h-6 w-6" />
          </span>
        ) : heat === "some" ? (
          <span className="block rounded-full" style={{ boxShadow: `0 0 0 2px ${color}` }}>
            <CatIcon name={name} size="round" />
          </span>
        ) : (
          <span className="flex h-13 w-13 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <IconByName icon={icon} className="h-6 w-6" />
          </span>
        )}
        {mine && (
          <span className="absolute -right-2 -top-1 rounded-full border-2 border-white bg-violet-600 px-1.5 text-[9px] font-bold leading-4 text-white">
            নিজের
          </span>
        )}
      </span>
      <span className={`line-clamp-2 text-[11px] font-semibold leading-tight ${heat === "none" ? "text-slate-500" : "text-slate-700"}`}>
        {name}
      </span>
      <span className={`font-num -mt-1 w-full truncate text-[10px] ${heat === "none" ? "text-slate-400" : "font-bold text-slate-900"}`}>
        {amount > 0 ? money(amount) : "—"}
      </span>
    </button>
  );
}
