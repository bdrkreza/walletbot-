"use client";

import { useState } from "react";
import Link from "next/link";
import { bn, taka } from "@/lib/format";

export interface DashData {
  month: string; // YYYY-MM
  isCurrent: boolean;
  today: number; // day of month the figures run to
  daysInMonth: number;
  daysLeft: number; // today included; 0 for past months
  income: number;
  expense: number;
  prevIncome: number;
  prevExpense: number;
  compareLabel: string;
  categories: { name: string; color: string; total: number; prev: number }[];
  daily: number[]; // expense per day, fixed categories left out
  fixedTotal: number;
  fixedNames: string[];
  budgets: { name: string; budget: number; spent: number; pct: number; level: "ok" | "warn" | "over" }[];
  /** Total budget for the month across all expenses, when one is set. */
  totalBudget: { budget: number; spent: number; pct: number; level: "ok" | "warn" | "over" } | null;
  debts: { person: string; direction: "lent" | "borrowed"; amount: number }[];
  latest: { id: string; category: string; color: string; note: string | null; date: string; amount: number }[];
}

const TABS = [
  { id: "summary", label: "সারাংশ" },
  { id: "daily", label: "দৈনিক" },
  { id: "category", label: "ক্যাটাগরি" },
  { id: "compare", label: "তুলনা" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const dateLabel = (iso: string) => `${bn(Number(iso.slice(8, 10)))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const STATUS = {
  ok: { bar: "#12805a", text: "#5b6b63" },
  warn: { bar: "#e0a02b", text: "#7a4a10" },
  over: { bar: "#c2432b", text: "#a33a20" },
};

function Change({ now, before, lowerIsGood = true }: { now: number; before: number; lowerIsGood?: boolean }) {
  const d = now - before;
  if (d === 0) return <span className="text-xs text-muted">আগের মতো</span>;
  const good = lowerIsGood ? d < 0 : d > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${good ? "text-[#0d6446]" : "text-[#a33a20]"}`}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={d > 0 ? "M12 19V5M6 11l6-6 6 6" : "M12 5v14M6 13l6 6 6-6"} />
      </svg>
      {taka(Math.abs(d))} {d > 0 ? "বেশি" : "কম"}
    </span>
  );
}

const card = "rounded-3xl border border-line bg-card";

export default function DashboardTabs({ data }: { data: DashData }) {
  const [tab, setTab] = useState<TabId>("summary");

  return (
    <>
      <div role="tablist" aria-label="ড্যাশবোর্ডের অংশ" className="grid grid-cols-4 gap-1 rounded-full border border-line bg-card p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`min-h-10 rounded-full text-sm font-semibold transition ${
              tab === t.id ? "bg-brand text-white" : "text-muted"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-3">
        {tab === "summary" && <Summary d={data} />}
        {tab === "daily" && <Daily d={data} />}
        {tab === "category" && <Categories d={data} />}
        {tab === "compare" && <Compare d={data} />}
      </div>
    </>
  );
}

function Summary({ d }: { d: DashData }) {
  const balance = d.income - d.expense;
  const saved = balance > 0 ? pct(balance, d.income) : 0;
  const C = 2 * Math.PI * 28;
  const variable = d.expense - d.fixedTotal;
  const toReceive = d.debts.filter((x) => x.direction === "lent").reduce((s, x) => s + x.amount, 0);
  const toPay = d.debts.filter((x) => x.direction === "borrowed").reduce((s, x) => s + x.amount, 0);
  // With a total budget the daily allowance comes from what is left of it, else from cash in hand.
  const budgetLeft = d.totalBudget ? d.totalBudget.budget - d.totalBudget.spent : null;
  const spendable = budgetLeft ?? balance;

  return (
    <>
      <section className="flex items-center gap-3 rounded-[28px] bg-[#0f6b4b] p-5 text-white">
        <div className="min-w-0 flex-1">
          <p className="text-sm opacity-90">{d.isCurrent ? "হাতে আছে" : "মাসের ব্যালেন্স"}</p>
          <p className="text-3xl font-bold leading-tight">
            {balance < 0 ? "− " : ""}
            {taka(Math.abs(balance))}
          </p>
          <p className="mt-0.5 text-sm opacity-90">
            আয় {taka(d.income)} · খরচ {taka(d.expense)}
          </p>
        </div>
        {d.income > 0 && (
          <svg width="76" height="76" viewBox="0 0 72 72" role="img" aria-label={`আয়ের ${bn(saved)}% জমেছে`} className="shrink-0">
            <circle cx="36" cy="36" r="28" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="8" />
            {saved > 0 && (
              <circle cx="36" cy="36" r="28" fill="none" stroke="#f2c14e" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(saved / 100) * C} ${C}`} transform="rotate(-90 36 36)" />
            )}
            <text x="36" y="35" textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">{bn(saved)}%</text>
            <text x="36" y="49" textAnchor="middle" fontSize="10" fill="#fff">জমেছে</text>
          </svg>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        {d.isCurrent && spendable > 0 ? (
          <div className={`${card} p-3.5`}>
            <p className="text-sm text-muted">দিনে খরচ করা যায়</p>
            <p className="text-xl font-bold text-brand">{taka(Math.floor(spendable / d.daysLeft))}</p>
            <p className="text-xs text-muted">
              {budgetLeft !== null ? "বাজেটের বাকি" : "হাতের টাকা"} ÷ {bn(d.daysLeft)} দিন
            </p>
          </div>
        ) : (
          <div className={`${card} p-3.5`}>
            <p className="text-sm text-muted">মোট খরচ</p>
            <p className="text-xl font-bold">{taka(d.expense)}</p>
            <p className="text-xs text-muted">{bn(d.categories.filter((c) => c.total > 0).length)}টা ক্যাটাগরিতে</p>
          </div>
        )}
        <div className={`${card} p-3.5`}>
          <p className="text-sm text-muted">দিনে গড় খরচ</p>
          <p className="text-xl font-bold">{taka(Math.round(variable / d.today))}</p>
          <p className="text-xs text-muted">{d.fixedTotal > 0 ? `${d.fixedNames.join(", ")} বাদে` : `${bn(d.today)} দিনের হিসাবে`}</p>
        </div>
      </div>

      <section className={`${card} p-4`}>
        <div className="flex items-center justify-between">
          <h2 className="font-bold">বাজেট</h2>
          <Link href="/budget" className="flex min-h-11 items-center text-sm font-semibold text-brand">
            {d.budgets.length > 0 || d.totalBudget ? "বাজেট পেজ" : "বাজেট সেট করুন"}
          </Link>
        </div>
        {d.totalBudget && (
          <div className="mb-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">মোট বাজেট</span>
              <span>
                <b>{taka(d.totalBudget.spent)}</b> <span className="text-muted">/ {bn(d.totalBudget.budget)}</span>
              </span>
            </div>
            <span className="mt-1.5 block h-2.5 rounded-full bg-line">
              <span
                className="block h-full rounded-full"
                style={{ width: `${Math.min(d.totalBudget.pct, 100)}%`, background: STATUS[d.totalBudget.level].bar }}
              />
            </span>
            <p className="mt-1 text-xs" style={{ color: STATUS[d.totalBudget.level].text }}>
              {budgetLeft! >= 0 ? `${taka(budgetLeft!)} বাকি` : `${taka(-budgetLeft!)} বেশি খরচ হয়েছে`} ·{" "}
              {bn(Math.round(d.totalBudget.pct))}%
            </p>
          </div>
        )}
        {d.budgets.length === 0 ? (
          !d.totalBudget && (
            <p className="text-sm text-muted">মাসের মোট বাজেট বা ক্যাটাগরি ধরে সীমা দিলে এখানে কতটা খরচ হলো দেখা যাবে।</p>
          )
        ) : (
          <ul className="flex flex-col gap-2.5">
            {d.budgets.slice(0, 4).map((b) => (
              <li key={b.name} className="flex items-center gap-2 text-sm">
                <span className="w-20 shrink-0 truncate font-semibold">{b.name}</span>
                <span className="h-2 flex-1 rounded-full bg-line">
                  <span className="block h-full rounded-full" style={{ width: `${Math.min(b.pct, 100)}%`, background: STATUS[b.level].bar }} />
                </span>
                <span className={`w-28 shrink-0 text-right ${b.level === "ok" ? "" : "font-semibold"}`} style={{ color: STATUS[b.level].text }}>
                  {bn(Math.round(b.pct))}%
                  {b.level === "over" ? " · ছাড়িয়েছে" : b.level === "warn" ? " · প্রায় শেষ" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h2 className="font-bold">ধার</h2>
          <span className="text-sm">
            <b className="text-[#0d6446]">পাব {taka(toReceive)}</b> · <b className="text-[#a33a20]">দেব {taka(toPay)}</b>
          </span>
        </div>
        {d.debts.length === 0 ? (
          <p className="mt-1 text-sm text-muted">কোনো বাকি ধার নেই।</p>
        ) : (
          <ul className="mt-1">
            {d.debts.slice(0, 5).map((x) => (
              <li key={`${x.direction}:${x.person}`} className="flex items-center gap-2.5 border-b border-line py-2 last:border-b-0">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    x.direction === "lent" ? "bg-[#e6f4ec] text-[#0d6446]" : "bg-[#fceae5] text-[#a33a20]"
                  }`}
                  aria-hidden="true"
                >
                  {x.person.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {x.person} <span className="text-xs text-muted">{x.direction === "lent" ? "দেবে" : "পাবে"}</span>
                </span>
                <b className={x.direction === "lent" ? "text-[#0d6446]" : "text-[#a33a20]"}>{taka(x.amount)}</b>
              </li>
            ))}
          </ul>
        )}
        {d.debts.length > 0 && (
          <Link href="/entries?t=debts" className="mt-1 flex min-h-11 items-center text-sm font-semibold text-brand">
            সব ধার দেখুন
          </Link>
        )}
      </section>
    </>
  );
}

function Daily({ d }: { d: DashData }) {
  const [picked, setPicked] = useState<number | null>(null);
  const shown = d.daily.slice(0, d.today);
  const total = shown.reduce((s, v) => s + v, 0);
  const avg = d.today > 0 ? total / d.today : 0;
  const max = Math.max(0, ...shown);
  const maxDay = shown.indexOf(max);
  const H = 140;
  const scale = max > 0 ? H / max : 0;
  const readDay = picked ?? (d.isCurrent ? d.today - 1 : maxDay);
  const monthName = MONTHS[Number(d.month.slice(5, 7)) - 1];

  return (
    <>
      <section className={`${card} p-4`}>
        <h2 className="font-bold">প্রতিদিনের খরচ</h2>
        <p className="text-sm text-muted">
          {d.fixedTotal > 0 && `${d.fixedNames.join(", ")} (${taka(d.fixedTotal)}) বাদে · `}
          দিনে গড় <b className="text-foreground">{taka(Math.round(avg))}</b>
        </p>

        {max === 0 ? (
          <p className="py-10 text-center text-muted">এই মাসে এখনো কোনো খরচ নেই।</p>
        ) : (
          <>
            <p className="mt-3 min-h-6 text-sm" aria-live="polite">
              <b>{bn(readDay + 1)} {monthName}</b>: {taka(d.daily[readDay])}
              {readDay === maxDay && <span className="text-muted"> · সবচেয়ে বেশি</span>}
            </p>
            <div className="relative mt-1" onMouseLeave={() => setPicked(null)}>
              <span
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#9aa69f]"
                style={{ bottom: avg * scale }}
                aria-hidden="true"
              />
              <span
                className="pointer-events-none absolute right-0 bg-card px-0.5 text-[11px] text-muted"
                style={{ bottom: avg * scale + 2 }}
                aria-hidden="true"
              >
                গড়
              </span>
              <div
                className="grid items-end gap-x-0.5 border-b border-line"
                style={{ gridTemplateColumns: `repeat(${d.daysInMonth}, minmax(0, 1fr))`, height: H }}
              >
                {d.daily.map((v, i) => {
                  const future = i >= d.today;
                  const active = i === readDay;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={future}
                      onMouseEnter={() => setPicked(i)}
                      onFocus={() => setPicked(i)}
                      onClick={() => setPicked(i)}
                      aria-label={`${bn(i + 1)} তারিখ: ${taka(v)}`}
                      className="flex h-full items-end"
                    >
                      <span
                        className="block w-full rounded-t-[3px]"
                        style={{
                          height: future ? 3 : Math.max(v > 0 ? 3 : 1, v * scale),
                          background: future ? "#dde3db" : active ? "#0d6446" : v > 0 ? "#12805a" : "#dde3db",
                          opacity: !future && picked !== null && !active ? 0.55 : 1,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-muted">
              <span>১</span>
              {d.isCurrent && d.today > 3 && d.today < d.daysInMonth - 2 && (
                <span className="font-bold text-[#0d6446]">আজ {bn(d.today)}</span>
              )}
              <span>{bn(d.daysInMonth)}</span>
            </div>
          </>
        )}
      </section>

      <section className={`${card} px-4 py-1`}>
        <div className="flex items-center justify-between pb-1 pt-3">
          <h2 className="font-bold">সর্বশেষ খরচ</h2>
          <Link href="/entries" className="flex min-h-11 items-center text-sm font-semibold text-brand">
            সব দেখুন
          </Link>
        </div>
        {d.latest.length === 0 ? (
          <p className="pb-4 text-sm text-muted">কোনো খরচ নেই।</p>
        ) : (
          <ul>
            {d.latest.map((r) => (
              <li key={r.id} className="flex items-center gap-2.5 border-b border-line py-2.5 last:border-b-0">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.category}</p>
                  <p className="truncate text-xs text-muted">
                    {r.note ? `${r.note} · ` : ""}
                    {dateLabel(r.date)}
                  </p>
                </div>
                <b className="text-[#a33a20]">− {taka(r.amount)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Categories({ d }: { d: DashData }) {
  const cats = d.categories.filter((c) => c.total > 0);
  const r = 70;
  const C = 2 * Math.PI * r;
  const gap = cats.length > 1 ? 2.5 : 0;
  const segments = cats.map((c, i) => ({
    ...c,
    len: (c.total / d.expense) * C,
    start: (cats.slice(0, i).reduce((s, x) => s + x.total, 0) / d.expense) * C,
  }));
  const diff = d.expense - d.prevExpense;

  return (
    <section className={`${card} p-4`}>
      <h2 className="font-bold">কোথায় খরচ হলো</h2>
      {cats.length === 0 ? (
        <p className="py-10 text-center text-muted">এই মাসে কোনো খরচ নেই।</p>
      ) : (
        <>
          <div className="mt-2 flex justify-center">
            <svg
              width="180"
              height="180"
              viewBox="0 0 200 200"
              role="img"
              aria-label={`মোট খরচ ${taka(d.expense)}: ${cats.map((c) => `${c.name} ${bn(pct(c.total, d.expense))}%`).join(", ")}`}
            >
              {segments.map((c) => (
                <circle
                  key={c.name}
                  cx="100"
                  cy="100"
                  r={r}
                  fill="none"
                  stroke={c.color}
                  strokeWidth="24"
                  strokeDasharray={`${Math.max(c.len - gap, 0.5)} ${C}`}
                  strokeDashoffset={-c.start}
                  transform="rotate(-90 100 100)"
                />
              ))}
              <text x="100" y="92" textAnchor="middle" fontSize="13" fill="#5b6b63">মোট খরচ</text>
              <text x="100" y="116" textAnchor="middle" fontSize="20" fontWeight="700" fill="#1d2b26">{taka(d.expense)}</text>
            </svg>
          </div>
          <p className="mb-1 mt-2 text-xs text-muted">পাশের তুলনা: {d.compareLabel}</p>
          <ul>
            {cats.map((c) => (
              <li key={c.name} className="flex items-center gap-2.5 border-b border-line py-2 last:border-b-0">
                <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: c.color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {c.name} <span className="text-sm font-normal text-muted">{bn(pct(c.total, d.expense))}%</span>
                  </p>
                  <Change now={c.total} before={c.prev} />
                </div>
                <b>{taka(c.total)}</b>
              </li>
            ))}
          </ul>
          {d.prevExpense > 0 && (
            <p className={`mt-2 rounded-2xl px-3 py-2 text-sm ${diff <= 0 ? "bg-[#eef6f1] text-[#0d6446]" : "bg-[#fdf0ed] text-[#a33a20]"}`}>
              গত মাসের একই সময়ের চেয়ে মোট <b>{taka(Math.abs(diff))} {diff <= 0 ? "কম" : "বেশি"}</b> খরচ হয়েছে।
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Compare({ d }: { d: DashData }) {
  const cats = d.categories;
  const max = Math.max(1, ...cats.map((c) => Math.max(c.total, c.prev)));

  return (
    <>
      <p className="px-1 text-sm text-muted">{d.compareLabel}</p>
      <div className="grid grid-cols-2 gap-2.5">
        <div className={`${card} p-3.5`}>
          <p className="text-sm text-muted">খরচ</p>
          <p className="text-xl font-bold">{taka(d.expense)}</p>
          <Change now={d.expense} before={d.prevExpense} />
        </div>
        <div className={`${card} p-3.5`}>
          <p className="text-sm text-muted">আয়</p>
          <p className="text-xl font-bold text-brand">{taka(d.income)}</p>
          <Change now={d.income} before={d.prevIncome} lowerIsGood={false} />
        </div>
      </div>

      <section className={`${card} px-4 pb-1 pt-3`}>
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <h2 className="font-bold">ক্যাটাগরি ধরে</h2>
          <div className="flex gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-3.5 rounded-sm bg-foreground" />এ মাসে
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1 w-3.5 rounded-sm bg-[#b4bfb8]" />গত মাসে
            </span>
          </div>
        </div>
        {cats.length === 0 ? (
          <p className="py-8 text-center text-muted">তুলনা করার মতো খরচ নেই।</p>
        ) : (
          <ul>
            {cats.map((c) => (
              <li key={c.name} className="border-b border-line py-2.5 last:border-b-0">
                <div className="flex items-center gap-2">
                  <span className="flex-1 font-semibold">{c.name}</span>
                  <Change now={c.total} before={c.prev} />
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="h-2.5 rounded-r" style={{ width: `${(c.total / max) * 72}%`, minWidth: c.total > 0 ? 3 : 0, background: c.color }} />
                  <span className="text-xs font-bold">{taka(c.total)}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="h-1.5 rounded-r bg-[#b4bfb8]" style={{ width: `${(c.prev / max) * 72}%`, minWidth: c.prev > 0 ? 3 : 0 }} />
                  <span className="text-xs text-muted">{taka(c.prev)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
