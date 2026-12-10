"use client";

import { ArrowLeft, ArrowLeftRight, ArrowRight, Download, Hash, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { bn, dayLabel, money, shortDate } from "@/lib/format";
import type { TransferRow, TxRow } from "@/lib/queries";
import { tagQuery, tagTotals } from "@/lib/tags";
import { filtersFrom, filterTransfers, filterTx, type TxFilters } from "@/lib/tx-match";
import { WALLETS, walletLabel, walletMeta } from "@/lib/wallets";

type Kind = TxFilters["kind"];

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function SearchClient({
  rows,
  transfers,
  from,
  to,
  today,
}: {
  rows: TxRow[];
  transfers: TransferRow[];
  from: string;
  to: string;
  today: string;
}) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const { openEntry } = useAppUI();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [query, setQuery] = useState(params.get("q") ?? "");
  const f = { ...filtersFrom((k) => params.get(k)), q: query };
  const { kind, wallet, cat } = f;
  const minText = params.get("min") ?? "";
  const maxText = params.get("max") ?? "";
  const [filtersOpen, setFiltersOpen] = useState(!!(cat || minText || maxText || params.get("from")));

  /** Writes filters into the address, so the search can be shared, reloaded and exported. */
  function setParams(change: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(change)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }

  // Typing updates the address after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => {
      if ((params.get("q") ?? "") !== query.trim()) setParams({ q: query.trim() || null });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const txs = filterTx(rows, f, catalog, lang);
  // Tags in this period, for one-tap filtering ("#ঈদ": everything spent on Eid).
  const tags = tagTotals(rows).slice(0, 12);
  const activeTag = tagQuery(query);
  const moves = filterTransfers(transfers, f);

  let income = 0;
  let expense = 0;
  for (const r of txs) {
    if (r.kind === "income") income += r.amount;
    else expense += r.amount;
  }

  // Newest day first; each day's transactions, then its transfers.
  type Item = { kind: "tx"; row: TxRow } | { kind: "move"; row: TransferRow };
  const days = new Map<string, Item[]>();
  for (const r of txs) days.set(r.occurred_on, [...(days.get(r.occurred_on) ?? []), { kind: "tx", row: r }]);
  for (const x of moves) days.set(x.occurred_on, [...(days.get(x.occurred_on) ?? []), { kind: "move", row: x }]);
  const dayList = [...days.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));

  const exportQuery = new URLSearchParams({ from, to });
  for (const k of ["q", "kind", "wallet", "cat", "min", "max"]) {
    const v = params.get(k);
    if (v) exportQuery.set(k, v);
  }

  const ranges = [
    { label: t("৩০ দিন", "30 days"), from: addDays(today, -29) },
    { label: t("৯০ দিন", "90 days"), from: addDays(today, -89) },
    { label: t("এ বছর", "This year"), from: `${today.slice(0, 4)}-01-01` },
    { label: t("১ বছর", "1 year"), from: addDays(today, -364) },
  ];

  const chip = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 transition ${
      active ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-600 ring-slate-200 hover:ring-emerald-300"
    }`;
  const input =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">{t("হিসাব খুঁজুন", "Search entries")}</h2>
        <a
          href={`/api/export?${exportQuery}`}
          className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-slate-200 transition hover:text-emerald-700 hover:ring-emerald-300"
        >
          <Download className="h-3.5 w-3.5" /> CSV
        </a>
      </div>

      <div className="relative flex gap-2">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          autoFocus={!query}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("নোট, খাত বা টাকা খুঁজুন", "Search notes, categories or amounts")}
          placeholder={t("নোট, খাত বা টাকা (যেমন: ভাড়া, ৫০০)", "Note, category or amount (e.g. rent, 500)")}
          className="w-full rounded-xl border border-slate-200/90 bg-white py-2.5 pl-9 pr-3 text-sm transition focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
        />
        <button
          type="button"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
          aria-label={t("ফিল্টার", "Filters")}
          className={`flex w-11 shrink-0 items-center justify-center rounded-xl ring-1 transition ${
            filtersOpen ? "bg-emerald-50 text-emerald-700 ring-emerald-300" : "bg-white text-slate-500 ring-slate-200"
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label={t("ধরন", "Type")}>
        {(
          [
            ["all", t("সব", "All")],
            ["expense", t("ব্যয়", "Expense")],
            ["income", t("আয়", "Income")],
            ["transfer", t("ট্রান্সফার", "Transfers")],
          ] as [Kind, string][]
        ).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setParams({ kind: k === "all" ? null : k })} className={chip(kind === k)}>
            {label}
          </button>
        ))}
        <span className="w-px shrink-0 bg-slate-200" aria-hidden="true" />
        {WALLETS.map((w) => (
          <button
            key={w.id}
            type="button"
            aria-pressed={wallet === w.id}
            onClick={() => setParams({ wallet: wallet === w.id ? null : w.id })}
            className={chip(wallet === w.id)}
          >
            {walletLabel(w, lang)}
          </button>
        ))}
      </div>

      {tags.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label={t("ট্যাগ", "Tags")}>
          {tags.map((x) => {
            const on = activeTag === x.tag;
            return (
              <button
                key={x.tag}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const next = on ? "" : `#${x.tag}`;
                  setQuery(next);
                  setParams({ q: next || null });
                }}
                className={`${chip(on)} inline-flex items-center gap-1`}
              >
                <Hash className="h-3 w-3" aria-hidden="true" />
                {x.tag}
                {x.spent > 0 && <span className={on ? "text-white/80" : "text-slate-400"}>{money(x.spent)}</span>}
              </button>
            );
          })}
        </div>
      )}

      {filtersOpen && (
        <div className="card-shadow space-y-3 rounded-2xl border border-slate-900/6 bg-white p-3.5">
          <div>
            <span className="mb-1.5 block text-[11px] font-bold text-slate-500">{t("সময়", "Period")}</span>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {ranges.map((r) => (
                <button
                  key={r.label}
                  type="button"
                  onClick={() => setParams({ from: r.from, to: null })}
                  className={chip(from === r.from && to === today)}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="text-[11px] font-semibold text-slate-500">
                {t("শুরু", "From")}
                <input type="date" value={from} max={to} onChange={(e) => e.target.value && setParams({ from: e.target.value })} className={input} />
              </label>
              <label className="text-[11px] font-semibold text-slate-500">
                {t("শেষ", "To")}
                <input type="date" value={to} min={from} onChange={(e) => e.target.value && setParams({ to: e.target.value })} className={input} />
              </label>
            </div>
          </div>
          <label className="block text-[11px] font-semibold text-slate-500">
            {t("খাত", "Category")}
            <select value={cat} onChange={(e) => setParams({ cat: e.target.value || null })} className={input}>
              <option value="">{t("সব খাত", "All categories")}</option>
              {(["expense", "income"] as const).map((k) => (
                <optgroup key={k} label={k === "expense" ? t("ব্যয়", "Expense") : t("আয়", "Income")}>
                  {catalog.names(k).map((n) => (
                    <option key={n} value={n}>
                      {nameIn(n, lang)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-semibold text-slate-500">
              {t("কমপক্ষে ৳", "Min ৳")}
              <input inputMode="decimal" defaultValue={minText} onBlur={(e) => setParams({ min: e.target.value.trim() || null })} className={input} />
            </label>
            <label className="text-[11px] font-semibold text-slate-500">
              {t("সর্বোচ্চ ৳", "Max ৳")}
              <input inputMode="decimal" defaultValue={maxText} onBlur={(e) => setParams({ max: e.target.value.trim() || null })} className={input} />
            </label>
          </div>
          {(cat || minText || maxText) && (
            <button
              type="button"
              onClick={() => setParams({ cat: null, min: null, max: null })}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600"
            >
              <X className="h-3.5 w-3.5" /> {t("ফিল্টার মুছুন", "Clear filters")}
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between rounded-2xl bg-white px-3.5 py-2.5 text-[11px] ring-1 ring-slate-100">
        <span className="font-semibold text-slate-500">
          {shortDate(from, lang)} – {shortDate(to, lang)} · {t(`${bn(txs.length + moves.length)}টি`, `${txs.length + moves.length} found`)}
        </span>
        <span className="font-num font-bold">
          <span className="text-emerald-600">+{money(income)}</span> <span className="text-rose-600">-{money(expense)}</span>
        </span>
      </div>

      {dayList.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/70 bg-white p-8 text-center text-xs text-slate-400">
          {t("কিছু পাওয়া যায়নি। অন্য শব্দ বা সময় দিয়ে চেষ্টা করুন।", "Nothing found. Try other words or a longer period.")}
        </div>
      ) : (
        dayList.map(([day, items]) => (
          <section key={day}>
            <h3 className="mb-1.5 px-1 text-[11px] font-bold text-slate-500">{dayLabel(day, lang)}</h3>
            <ul className="card-shadow divide-y divide-slate-100 rounded-2xl border border-slate-900/6 bg-white">
              {items.map((it) =>
                it.kind === "tx" ? (
                  <li key={it.row.id}>
                    <button
                      type="button"
                      onClick={() =>
                        openEntry(it.row.kind, {
                          id: it.row.id,
                          kind: it.row.kind,
                          amount: it.row.amount,
                          category: catOf(it.row),
                          sub: it.row.sub,
                          wallet: it.row.wallet,
                          date: it.row.occurred_on,
                          note: it.row.note ?? "",
                        })
                      }
                      className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50"
                    >
                      <CatIcon name={catOf(it.row)} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-slate-900">
                          {it.row.note || catalog.subName(catOf(it.row), it.row.sub, lang) || nameIn(catOf(it.row), lang)}
                        </span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {nameIn(catOf(it.row), lang)} · {walletLabel(walletMeta(it.row.wallet), lang)}
                        </span>
                      </span>
                      <span className={`font-num shrink-0 text-[13px] font-bold ${it.row.kind === "income" ? "text-emerald-600" : "text-rose-600"}`}>
                        {it.row.kind === "income" ? "+" : "-"}
                        {money(it.row.amount)}
                      </span>
                    </button>
                  </li>
                ) : (
                  <li key={it.row.id} className="flex items-center gap-3 px-3.5 py-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600" aria-hidden="true">
                      <ArrowLeftRight className="h-4 w-4" />
                    </span>
                    <span className="flex min-w-0 flex-1 items-center gap-1 text-[13px] font-semibold text-slate-900">
                      {walletLabel(walletMeta(it.row.from), lang)}
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      {walletLabel(walletMeta(it.row.to), lang)}
                    </span>
                    <span className="font-num shrink-0 text-[13px] font-bold text-sky-700">{money(it.row.amount)}</span>
                  </li>
                ),
              )}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
