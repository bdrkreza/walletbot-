"use client";

import { ArrowLeft, ArrowLeftRight, ArrowRight, ChevronLeft, ChevronRight, Download, Hash, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAppUI } from "@/components/AppUI";
import { Sheet } from "@/components/Sheet";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { bn, dayLabel, monthLabel, monthRange, money, shiftMonth, shortDate } from "@/lib/format";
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

/** Last day of a month (YYYY-MM). */
const monthEnd = (month: string) => addDays(monthRange(month)[1], -1);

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
  // The period is a month by default, stepped with the arrows; other periods come from the filters.
  const month = to.slice(0, 7);
  const wholeMonth = from === `${month}-01` && to === monthEnd(month);
  const thisMonth = today.slice(0, 7);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = [cat, minText, maxText].filter(Boolean).length + (wholeMonth ? 0 : 1);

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


  /** Shows a whole month; this month keeps the address clean. */
  const goMonth = (m: string) => setParams(m === thisMonth ? { from: null, to: null } : { from: `${m}-01`, to: monthEnd(m) });
  const prevMonth = wholeMonth ? shiftMonth(month, -1) : month;
  const nextMonth = shiftMonth(month, 1);

  const chip = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 transition ${
      active ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-600 ring-slate-200 hover:ring-emerald-300"
    }`;

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">{t("হিসাব খুঁজুন", "Search entries")}</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((v) => !v)}
            aria-label={filterCount ? t(`আরও ফিল্টার, ${bn(filterCount)}টি চালু`, `More filters, ${filterCount} on`) : t("আরও ফিল্টার", "More filters")}
            className={`relative flex h-9 w-9 items-center justify-center rounded-xl ring-1 transition ${
              filtersOpen ? "bg-emerald-50 text-emerald-700 ring-emerald-300" : "bg-white text-slate-500 ring-slate-200"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            {filterCount > 0 && (
              <span className="font-num absolute -right-1.5 -top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white" aria-hidden="true">
                {bn(filterCount)}
              </span>
            )}
          </button>
          <a
            href={`/api/export?${exportQuery}`}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-slate-200 transition hover:text-emerald-700 hover:ring-emerald-300"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
        </div>
      </div>

      <div className="relative">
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
      </div>

      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-200/70 p-1" role="group" aria-label={t("ধরন", "Type")}>
        {(
          [
            ["all", t("সব", "All")],
            ["expense", t("ব্যয়", "Expense")],
            ["income", t("আয়", "Income")],
            ["transfer", t("ট্রান্সফার", "Transfers")],
          ] as [Kind, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setParams({ kind: k === "all" ? null : k })}
            className={`min-h-9 rounded-xl text-xs font-bold transition ${kind === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => goMonth(prevMonth)}
          aria-label={t(`আগের মাস: ${monthLabel(prevMonth)}`, `Previous month: ${monthLabel(prevMonth, "en")}`)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-600 ring-1 ring-slate-200 transition hover:text-emerald-700 hover:ring-emerald-300"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-label={t("অন্য সময় বাছুন", "Pick another period")}
          className="flex h-10 min-w-0 flex-1 items-center justify-center truncate rounded-xl bg-white px-2 text-sm font-bold text-slate-900 ring-1 ring-slate-200"
        >
          {wholeMonth ? monthLabel(month, lang) : `${shortDate(from, lang)} – ${shortDate(to, lang)}`}
        </button>
        <button
          type="button"
          onClick={() => goMonth(nextMonth)}
          disabled={nextMonth > thisMonth}
          aria-label={t(`পরের মাস: ${monthLabel(nextMonth)}`, `Next month: ${monthLabel(nextMonth, "en")}`)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-600 ring-1 ring-slate-200 transition hover:text-emerald-700 hover:ring-emerald-300 disabled:opacity-40 disabled:hover:text-slate-600 disabled:hover:ring-slate-200"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label={t("ওয়ালেট", "Wallet")}>
        <button type="button" aria-pressed={wallet === "all"} onClick={() => setParams({ wallet: null })} className={chip(wallet === "all")}>
          {t("সব ওয়ালেট", "All wallets")}
        </button>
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
        <FilterSheet
          from={from}
          to={to}
          today={today}
          cat={cat}
          minText={minText}
          maxText={maxText}
          onApply={(change) => {
            setFiltersOpen(false);
            setParams(change);
          }}
          onClose={() => setFiltersOpen(false)}
        />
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

const field =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

/**
 * The other filters in a sheet. Choices are kept here until "দেখুন", because the results
 * reload with every change of period: changing the dates one by one would close the sheet.
 */
function FilterSheet({
  from,
  to,
  today,
  cat,
  minText,
  maxText,
  onApply,
  onClose,
}: {
  from: string;
  to: string;
  today: string;
  cat: string;
  minText: string;
  maxText: string;
  onApply: (change: Record<string, string | null>) => void;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const thisMonth = today.slice(0, 7);
  const [start, end] = [`${thisMonth}-01`, monthEnd(thisMonth)];
  const [dFrom, setFrom] = useState(from);
  const [dTo, setTo] = useState(to);
  const [dCat, setCat] = useState(cat);
  const [dMin, setMin] = useState(minText);
  const [dMax, setMax] = useState(maxText);

  function apply() {
    const [a, b] = dFrom <= dTo ? [dFrom, dTo] : [dTo, dFrom];
    const usual = a === start && b === end;
    onApply({
      from: usual ? null : a,
      to: usual ? null : b,
      cat: dCat || null,
      min: dMin.trim() || null,
      max: dMax.trim() || null,
    });
  }

  function reset() {
    setFrom(start);
    setTo(end);
    setPicking(false);
    setView(thisMonth);
    setCat("");
    setMin("");
    setMax("");
  }

  // Four usual periods as chips; any other is tapped on the calendar: first the start, then the end.
  const lastMonth = shiftMonth(thisMonth, -1);
  const presets: { id: string; label: string; from: string; to: string }[] = [
    { id: "today", label: t("আজ", "Today"), from: today, to: today },
    { id: "week", label: t("৭ দিন", "7 days"), from: addDays(today, -6), to: today },
    { id: "month", label: t("এই মাস", "This month"), from: start, to: end },
    { id: "last", label: t("গত মাস", "Last month"), from: `${lastMonth}-01`, to: monthEnd(lastMonth) },
  ];
  const [lo, hi] = dFrom <= dTo ? [dFrom, dTo] : [dTo, dFrom];
  const preset = presets.find((x) => x.from === lo && x.to === hi)?.id ?? null;
  const [view, setView] = useState((hi > today ? today : hi).slice(0, 7));
  /** True after the first tap on the calendar, until the end day is tapped. */
  const [picking, setPicking] = useState(false);

  function tapDay(day: string) {
    if (!picking) {
      setFrom(day);
      setTo(day);
      setPicking(true);
    } else {
      if (day < dFrom) setFrom(day);
      else setTo(day);
      setPicking(false);
    }
  }

  // "১৩ ডিসে", "১ – ৩১ ডিসে" or "২৮ নভে – ৫ ডিসে".
  const rangeText =
    lo === hi
      ? shortDate(lo, lang)
      : lo.slice(0, 7) === hi.slice(0, 7)
        ? `${bn(Number(lo.slice(8, 10)), lang)} – ${shortDate(hi, lang)}`
        : `${shortDate(lo, lang)} – ${shortDate(hi, lang)}`;
  const dayCount = Math.round((Date.parse(`${hi}T12:00:00Z`) - Date.parse(`${lo}T12:00:00Z`)) / 86_400_000) + 1;

  const blanks = new Date(`${view}-01T12:00:00Z`).getUTCDay();
  const monthDays = Number(monthEnd(view).slice(8, 10));
  const weekdays = lang === "en" ? ["S", "M", "T", "W", "T", "F", "S"] : ["র", "সো", "ম", "বু", "বৃ", "শু", "শ"];
  const prevView = shiftMonth(view, -1);
  const nextView = shiftMonth(view, 1);

  const chip = (on: boolean) =>
    `inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-bold transition ${
      on ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
    }`;
  const navBtn =
    "flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition hover:text-emerald-700 disabled:opacity-40 disabled:hover:text-slate-600";

  return (
    <Sheet title={t("ফিল্টার", "Filters")} onClose={onClose} tall={false}>
      <div className="space-y-4 px-5 pb-4 pt-3.5">
        <div>
          <span className="mb-2 block text-xs font-bold text-slate-500">{t("সময়", "Period")}</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("সময় বাছাই", "Pick a period")}>
            {presets.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={preset === x.id && !picking}
                onClick={() => {
                  setFrom(x.from);
                  setTo(x.to);
                  setPicking(false);
                  setView(x.to > today ? thisMonth : x.to.slice(0, 7));
                }}
                className={chip(preset === x.id && !picking)}
              >
                {x.label}
              </button>
            ))}
          </div>

          <div className="mt-3 rounded-2xl border border-slate-200 p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setView(prevView)}
                aria-label={t(`আগের মাস: ${monthLabel(prevView)}`, `Previous month: ${monthLabel(prevView, "en")}`)}
                className={navBtn}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-sm font-bold text-slate-900" aria-live="polite">
                {monthLabel(view, lang)}
              </span>
              <button
                type="button"
                onClick={() => setView(nextView)}
                disabled={nextView > thisMonth}
                aria-label={t(`পরের মাস: ${monthLabel(nextView)}`, `Next month: ${monthLabel(nextView, "en")}`)}
                className={navBtn}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-y-0.5 text-center" role="group" aria-label={t("তারিখ বাছুন: প্রথমে শুরু, তারপর শেষ", "Pick dates: the start, then the end")}>
              {weekdays.map((w, i) => (
                <span key={i} className="py-1 text-[11px] font-bold text-slate-400" aria-hidden="true">
                  {w}
                </span>
              ))}
              {Array.from({ length: blanks }, (_, i) => (
                <span key={`b${i}`} />
              ))}
              {Array.from({ length: monthDays }, (_, i) => {
                const day = `${view}-${String(i + 1).padStart(2, "0")}`;
                const isEnd = day === lo || day === hi;
                const inside = day > lo && day < hi;
                const future = day > today;
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={future}
                    aria-pressed={isEnd || inside}
                    aria-label={shortDate(day, lang)}
                    onClick={() => tapDay(day)}
                    className={`font-num h-9 text-[13px] font-semibold transition ${
                      isEnd
                        ? "rounded-xl bg-emerald-700 text-white"
                        : inside
                          ? "bg-emerald-50 text-emerald-700"
                          : future
                            ? "text-slate-300"
                            : `rounded-xl text-slate-800 hover:bg-slate-100 ${day === today ? "ring-[1.5px] ring-inset ring-emerald-600" : ""}`
                    }`}
                  >
                    {bn(i + 1, lang)}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="mt-2 flex items-center justify-between text-xs text-slate-500" aria-live="polite">
            <span>{picking ? t("এবার শেষের দিনে চাপুন", "Now tap the last day") : t("বাছা হয়েছে", "Picked")}</span>
            <span className="font-num font-bold text-slate-900">
              {rangeText} · {t(`${bn(dayCount)} দিন`, `${dayCount} ${dayCount === 1 ? "day" : "days"}`)}
            </span>
          </p>
        </div>
        <label className="block text-xs font-semibold text-slate-500">
          {t("খাত", "Category")}
          <select value={dCat} onChange={(e) => setCat(e.target.value)} className={field}>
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
          <label className="text-xs font-semibold text-slate-500">
            {t("কমপক্ষে ৳", "Min ৳")}
            <input inputMode="decimal" value={dMin} onChange={(e) => setMin(e.target.value)} className={field} />
          </label>
          <label className="text-xs font-semibold text-slate-500">
            {t("সর্বোচ্চ ৳", "Max ৳")}
            <input inputMode="decimal" value={dMax} onChange={(e) => setMax(e.target.value)} className={field} />
          </label>
        </div>
      </div>
      <div className="sticky bottom-0 flex gap-2 border-t border-slate-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="button"
          onClick={reset}
          className="min-h-11 rounded-xl px-4 text-sm font-bold text-slate-600 ring-1 ring-slate-200 hover:text-rose-600"
        >
          {t("মুছুন", "Clear")}
        </button>
        <button type="button" onClick={apply} className="min-h-11 flex-1 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700">
          {t("দেখুন", "Show")}
        </button>
      </div>
    </Sheet>
  );
}
