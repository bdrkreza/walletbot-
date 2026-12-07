"use client";

import { ArrowDownCircle, ArrowDownLeft, ArrowUpCircle, ArrowUpRight, ChevronRight, Eye, EyeOff, LayoutGrid, MessageCircle, Pencil, Plus, Receipt, Search, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import WalletIcon from "@/components/WalletIcon";
import { colorFor, slugFor, subName } from "@/lib/categories";
import { categoryStats } from "@/lib/category-stats";
import { money, shortDate } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { WALLETS, walletMeta, type WalletId } from "@/lib/wallets";
import { deleteTx } from "./entry-actions";

const catName = (r: TxRow) => r.category?.name ?? "অন্যান্য";

const FILTERS = [
  { key: "all", label: "সব" },
  { key: "income", label: "আয়" },
  { key: "expense", label: "ব্যয়" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

const SHORTCUTS = [
  { label: "মাসের সারাংশ", href: "/dashboard" },
  { label: "বাজেটের অবস্থা", href: "/budget" },
  { label: "AI চ্যাট", href: "/chat" },
];

export interface DuesSummary {
  toReceive: number;
  toPay: number;
  people: number;
}

export default function HomeClient({
  rows,
  dues,
  month,
}: {
  rows: TxRow[];
  dues: DuesSummary;
  /** YYYY-MM when not the current month, to keep it in links. */
  month: string | null;
}) {
  const { openEntry, toast, confirm } = useAppUI();
  const [hidden, setHidden] = useState(false);
  const [wallet, setWallet] = useState<WalletId | "all">("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const shown = (n: number) => (hidden ? "৳ •••••" : money(n));

  const scoped = wallet === "all" ? rows : rows.filter((r) => r.wallet === wallet);
  let income = 0;
  let expense = 0;
  for (const r of scoped) {
    if (r.kind === "income") income += r.amount;
    else expense += r.amount;
  }

  const balances = useMemo(() => {
    const out = new Map<WalletId, number>();
    for (const r of rows) out.set(r.wallet, (out.get(r.wallet) ?? 0) + (r.kind === "income" ? r.amount : -r.amount));
    return out;
  }, [rows]);

  const topCats = categoryStats(scoped, "expense")
    .filter((s) => s.total > 0)
    .slice(0, 6);
  const catHref = (name?: string) =>
    `/categories${name ? `/${slugFor(name)}` : ""}${month ? `?m=${month}` : ""}`;

  const q = query.trim().toLowerCase();
  const list = scoped.filter(
    (r) =>
      (filter === "all" || r.kind === filter) &&
      (!q ||
        catName(r).toLowerCase().includes(q) ||
        (subName(catName(r), r.sub) ?? "").includes(q) ||
        (r.note ?? "").toLowerCase().includes(q) ||
        walletMeta(r.wallet).label.includes(q)),
  );

  function askDelete(r: TxRow) {
    confirm({
      title: "মুছে ফেলবেন?",
      message: "আপনি কি নিশ্চিতভাবে এটি মুছতে চান?",
      confirmLabel: "হ্যাঁ, মুছুন",
      onConfirm: async () => {
        const res = await deleteTx(r.id);
        toast(res.message);
      },
    });
  }

  return (
    <div className="space-y-4 px-4 pb-6 pt-3.5">
      {/* Hero balance */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-5 text-white shadow-lg shadow-emerald-700/20">
        <div className="hero-pattern pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -bottom-8 -right-8 h-36 w-36 rounded-full bg-white/10 blur-xl" />
        <div className="relative z-10">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium tracking-wide text-emerald-100">মোট ব্যালেন্স (Total Balance)</span>
            <button
              type="button"
              onClick={() => setHidden((v) => !v)}
              aria-label={hidden ? "ব্যালেন্স দেখুন" : "ব্যালেন্স লুকান"}
              aria-pressed={hidden}
              className="rounded-xl bg-white/15 p-1.5 text-white transition hover:bg-white/25"
            >
              {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <h2 className="font-num text-3xl font-extrabold tracking-tight">{shown(income - expense)}</h2>
            {wallet !== "all" && (
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium">{walletMeta(wallet).label}</span>
            )}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <HeroPill label="মোট আয়" value={shown(income)} tone="income" />
            <HeroPill label="মোট ব্যয়" value={shown(expense)} tone="expense" />
          </div>
        </div>
      </section>

      {/* AI assistant entry */}
      <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold leading-tight text-slate-900">AI হিসাব সহকারী</h3>
            <p className="text-[11px] leading-snug text-slate-500">লিখে বা বলে হিসাব রাখুন</p>
          </div>
        </div>
        <Link
          href="/voice"
          className="mt-3 flex w-full items-center gap-2 rounded-2xl bg-slate-100 px-3.5 py-3 text-left text-xs text-slate-500 transition hover:bg-slate-200/70"
        >
          <MessageCircle className="h-4 w-4 text-slate-400" />
          <span className="flex-1 truncate">যেমন: &quot;আজ বাজারে ৮০০ টাকা খরচ, ক্যাশে&quot;</span>
          <ArrowUpRight className="h-4 w-4 text-emerald-600" />
        </Link>
        <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto">
          {SHORTCUTS.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="shrink-0 rounded-full border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700"
            >
              {s.label}
            </Link>
          ))}
        </div>
      </section>

      {/* Wallets */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">ওয়ালেট ও অ্যাকাউন্ট</h3>
          {wallet !== "all" && (
            <button type="button" onClick={() => setWallet("all")} className="text-[11px] font-semibold text-emerald-600 hover:underline">
              সব দেখুন
            </button>
          )}
        </div>
        <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
          {WALLETS.map((w) => {
            const active = wallet === w.id;
            return (
              <button
                key={w.id}
                type="button"
                aria-pressed={active}
                onClick={() => setWallet(active ? "all" : w.id)}
                className={`w-32 shrink-0 rounded-2xl border p-3 text-left transition ${
                  active ? "border-slate-900 bg-slate-900 text-white shadow-md" : "border-slate-200/80 bg-white text-slate-800 hover:border-emerald-300"
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <WalletIcon id={w.id} />
                  {active && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
                </div>
                <span className={`block truncate text-[11px] font-medium ${active ? "text-slate-300" : "text-slate-500"}`}>{w.label}</span>
                <span className="font-num mt-0.5 block truncate text-xs font-extrabold">{shown(balances.get(w.id) ?? 0)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Dues */}
      <Link
        href="/dues"
        className="card-shadow flex items-center gap-3 rounded-2xl border border-slate-900/6 bg-white p-3.5 transition hover:border-emerald-300"
      >
        <div className="grid flex-1 grid-cols-2 gap-3">
          <div>
            <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
              <ArrowDownCircle className="h-3.5 w-3.5" /> পাবো
            </span>
            <span className="font-num block text-sm font-extrabold text-emerald-800">{money(dues.toReceive)}</span>
          </div>
          <div>
            <span className="flex items-center gap-1 text-[11px] font-bold text-rose-700">
              <ArrowUpCircle className="h-3.5 w-3.5" /> দেবো
            </span>
            <span className="font-num block text-sm font-extrabold text-rose-800">{money(dues.toPay)}</span>
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-slate-500">
          বাকি/পাওনা{dues.people > 0 ? ` (${dues.people} জন)` : ""}
          <ChevronRight className="h-4 w-4" />
        </span>
      </Link>

      {/* Spending by category */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">খাত অনুযায়ী খরচ</h3>
          <Link href={catHref()} className="flex items-center text-[11px] font-semibold text-emerald-600 hover:underline">
            সব খাত <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {topCats.length === 0 ? (
          <Link
            href={catHref()}
            className="flex items-center gap-2.5 rounded-2xl border border-dashed border-slate-200 bg-white/60 p-3 text-[11px] font-semibold text-slate-500"
          >
            <LayoutGrid className="h-4 w-4" /> এই মাসে এখনো কোনো খরচ নেই, খাতগুলো দেখুন
          </Link>
        ) : (
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
            {topCats.map((s) => (
              <Link
                key={s.name}
                href={catHref(s.name)}
                className="card-shadow relative w-28 shrink-0 overflow-hidden rounded-2xl border border-slate-900/6 bg-white p-3 transition hover:-translate-y-px hover:border-emerald-200"
              >
                <span
                  className="pointer-events-none absolute -right-5 -top-5 h-14 w-14 rounded-full opacity-15"
                  style={{ background: colorFor(s.name) }}
                />
                <CatIcon name={s.name} size="md" />
                <span className="mt-2 block truncate text-[11px] font-medium text-slate-500">{s.name}</span>
                <span className="font-num block truncate text-xs font-extrabold text-slate-900">{shown(s.total)}</span>
                <span className="mt-2 block h-1 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full" style={{ width: `${s.share}%`, background: colorFor(s.name) }} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Transactions */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">সাম্প্রতিক লেনদেন</h3>
          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-0.5" role="group" aria-label="ধরন">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  filter === f.key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="নোট বা খাত খুঁজুন"
            placeholder="নোট বা খাত খুঁজুন (যেমন: বাজার, বিকাশ)..."
            className="w-full rounded-xl border border-slate-200/90 bg-white py-2 pl-9 pr-3 text-xs transition focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />
        </div>

        <div className="space-y-2">
          {list.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/70 bg-white p-8 text-center">
              <Receipt className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              <p className="text-xs font-bold text-slate-700">কোনো লেনদেন পাওয়া যায়নি</p>
              <p className="mt-0.5 text-[11px] text-slate-400">নিচের + বাটনে ট্যাপ করে নতুন হিসাব যোগ করুন</p>
            </div>
          ) : (
            list.map((r) => {
              const name = catName(r);
              const w = walletMeta(r.wallet);
              const isIncome = r.kind === "income";
              return (
                <div
                  key={r.id}
                  className="card-shadow flex items-center justify-between gap-2.5 rounded-2xl border border-slate-900/6 bg-white p-3 transition hover:-translate-y-px"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <CatIcon name={name} size="lg" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">{r.note || name}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${w.badge}`}>{w.label}</span>
                        <span className="font-num text-[10px] text-slate-400">• {shortDate(r.occurred_on)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <span className={`font-num block text-xs font-extrabold ${isIncome ? "text-emerald-600" : "text-rose-600"}`}>
                        {isIncome ? "+" : "-"}
                        {money(r.amount)}
                      </span>
                      <span className="block max-w-24 truncate text-[10px] text-slate-400">{subName(name, r.sub) ?? name}</span>
                    </div>
                    <div className="flex flex-col gap-1 border-l border-slate-100 pl-1">
                      <button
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
                        aria-label={`${name} এডিট করুন`}
                        className="rounded-lg p-1 text-slate-400 hover:text-blue-600"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => askDelete(r)}
                        aria-label={`${name} মুছুন`}
                        className="rounded-lg p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Floating "নতুন হিসাব"; sticky so it stays above the bottom nav while scrolling. */}
      <div className="pointer-events-none sticky bottom-4 z-10 flex justify-end">
        <button
          type="button"
          onClick={() => openEntry()}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-slate-900/25 transition hover:bg-slate-800 active:scale-95"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
          নতুন হিসাব
        </button>
      </div>
    </div>
  );
}

function HeroPill({ label, value, tone }: { label: string; value: string; tone: "income" | "expense" }) {
  const Icon = tone === "income" ? ArrowDownLeft : ArrowUpRight;
  return (
    <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/12 p-2.5 backdrop-blur-xs">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
          tone === "income" ? "bg-emerald-400/25 text-emerald-200" : "bg-rose-400/25 text-rose-200"
        }`}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <span className="block text-[11px] leading-tight text-emerald-100">{label}</span>
        <span className="font-num block truncate text-sm font-bold text-white">{value}</span>
      </div>
    </div>
  );
}
