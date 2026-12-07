"use client";

import {
  ArrowDownCircle,
  ArrowDownLeft,
  ArrowUpCircle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  LayoutGrid,
  MessageCircle,
  Mic,
  Pencil,
  PieChart,
  Plus,
  Receipt,
  Search,
  Target,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import WalletIcon from "@/components/WalletIcon";
import { useCatalog } from "@/components/CatalogProvider";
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

/** Quick actions; the first row always shows, the rest behind "আরও দেখুন". */
type Action = { label: string; icon: LucideIcon; tone: string } & (
  | { href: string }
  | { entry: "expense" | "income" | "due" }
);
const ACTIONS: Action[] = [
  { label: "ব্যয় যোগ", icon: ArrowUpRight, tone: "bg-rose-50 text-rose-600", entry: "expense" },
  { label: "আয় যোগ", icon: ArrowDownLeft, tone: "bg-emerald-50 text-emerald-600", entry: "income" },
  { label: "বাকি/পাওনা", icon: Users, tone: "bg-amber-50 text-amber-600", entry: "due" },
  { label: "বলে হিসাব", icon: Mic, tone: "bg-slate-900 text-white", href: "/voice" },
  { label: "AI চ্যাট", icon: MessageCircle, tone: "bg-violet-50 text-violet-600", href: "/chat" },
  { label: "বাজেট", icon: Target, tone: "bg-teal-50 text-teal-600", href: "/budget" },
  { label: "বিশ্লেষণ", icon: PieChart, tone: "bg-sky-50 text-sky-600", href: "/dashboard" },
  { label: "খাতসমূহ", icon: LayoutGrid, tone: "bg-orange-50 text-orange-600", href: "/categories" },
];

/** Categories shown before "আরও দেখুন". */
const CATS_FOLDED = 8;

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
  const [moreActions, setMoreActions] = useState(false);
  const [moreCats, setMoreCats] = useState(false);

  const shown = (n: number) => (hidden ? "৳ •••••" : money(n));

  const catalog = useCatalog();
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

  // Every expense category, busiest first.
  const cats = categoryStats(catalog, scoped, "expense");
  const catHref = (name?: string) =>
    `/categories${name ? `/${catalog.slugFor(name)}` : ""}${month ? `?m=${month}` : ""}`;

  const q = query.trim().toLowerCase();
  const list = scoped.filter(
    (r) =>
      (filter === "all" || r.kind === filter) &&
      (!q ||
        catName(r).toLowerCase().includes(q) ||
        (catalog.subName(catName(r), r.sub) ?? "").includes(q) ||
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
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-5 pb-13 text-white shadow-lg shadow-emerald-700/20">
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

      {/* Quick actions, tucked under the hero */}
      <section className="card-shadow relative z-10 -mt-9 mx-1 rounded-3xl border border-slate-900/6 bg-white px-2 pb-1 pt-4">
        <div className="grid grid-cols-4 gap-y-3">
          {(moreActions ? ACTIONS : ACTIONS.slice(0, 4)).map((a) => {
            const icon = (
              <span className={`flex h-13 w-13 items-center justify-center rounded-full ${a.tone}`} aria-hidden="true">
                <a.icon className="h-6 w-6" />
              </span>
            );
            return "href" in a ? (
              <ServiceItem key={a.label} icon={icon} label={a.label} href={a.href} />
            ) : (
              <ServiceItem key={a.label} icon={icon} label={a.label} onClick={() => openEntry(a.entry)} />
            );
          })}
        </div>
        <FoldToggle open={moreActions} onToggle={() => setMoreActions((v) => !v)} />
      </section>

      {/* Wallets */}
      <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white px-2 pb-3 pt-3.5">
        <div className="mb-3 flex items-center justify-between px-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">ওয়ালেট ও অ্যাকাউন্ট</h3>
          {wallet !== "all" && (
            <button type="button" onClick={() => setWallet("all")} className="text-[11px] font-semibold text-emerald-600 hover:underline">
              সব দেখুন
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 gap-y-3">
          {WALLETS.map((w) => (
            <ServiceItem
              key={w.id}
              icon={<WalletIcon id={w.id} size="round" />}
              label={w.label}
              value={shown(balances.get(w.id) ?? 0)}
              active={wallet === w.id}
              onClick={() => setWallet(wallet === w.id ? "all" : w.id)}
            />
          ))}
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
      <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white px-2 pb-1 pt-3.5">
        <div className="mb-3 flex items-center justify-between px-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">খাত অনুযায়ী খরচ</h3>
          <Link href={catHref()} className="flex items-center text-[11px] font-semibold text-emerald-600 hover:underline">
            বিস্তারিত <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-4 gap-y-3">
          {(moreCats ? cats : cats.slice(0, CATS_FOLDED)).map((s) => (
            <ServiceItem
              key={s.name}
              icon={<CatIcon name={s.name} size="round" />}
              label={s.name}
              value={s.total > 0 ? shown(s.total) : "—"}
              dim={s.total === 0}
              href={catHref(s.name)}
            />
          ))}
        </div>
        {cats.length > CATS_FOLDED && <FoldToggle open={moreCats} onToggle={() => setMoreCats((v) => !v)} />}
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
                      <span className="block max-w-24 truncate text-[10px] text-slate-400">{catalog.subName(name, r.sub) ?? name}</span>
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

/** One cell of a service grid: a round icon with its label (and value) under it. */
function ServiceItem({
  icon,
  label,
  value,
  href,
  onClick,
  active = false,
  dim = false,
}: {
  icon: ReactNode;
  label: string;
  value?: string;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  dim?: boolean;
}) {
  const cls = `group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-1 text-center transition ${dim ? "opacity-55 hover:opacity-100" : ""}`;
  const body = (
    <>
      <span
        className={`rounded-full p-0.5 ring-2 transition group-hover:scale-105 group-active:scale-95 ${
          active ? "ring-emerald-500" : "ring-transparent"
        }`}
      >
        {icon}
      </span>
      <span className={`line-clamp-2 text-[11px] font-semibold leading-tight ${active ? "text-emerald-700" : "text-slate-700"}`}>{label}</span>
      {value && <span className="font-num -mt-1 w-full truncate text-[10px] font-bold text-slate-500">{value}</span>}
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-pressed={active || undefined} className={cls}>
      {body}
    </button>
  );
}

/** "আরও দেখুন ⌄" / "বন্ধ করুন ⌃" under a service grid. */
function FoldToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <div className="mt-1 flex justify-center">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex items-center gap-1 rounded-t-2xl px-4 py-1.5 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-50"
      >
        {open ? "বন্ধ করুন" : "আরও দেখুন"}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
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
