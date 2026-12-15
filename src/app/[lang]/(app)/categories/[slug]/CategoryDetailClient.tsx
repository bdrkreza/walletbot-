"use client";

import { ArrowDownRight, ArrowLeft, ArrowUpRight, CalendarDays, Hash, Pencil, Receipt, Target } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import CategoryForm from "@/components/CategoryForm";
import SwipeRow from "@/components/SwipeRow";
import { useDeleteEntry } from "@/components/use-delete-entry";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { change } from "@/lib/category-stats";
import { bn, money, shortDate } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { walletLabel, walletMeta } from "@/lib/wallets";

type Tab = "list" | "types" | "daily";

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";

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
  const { openEntry, toast } = useAppUI();
  const deleteEntry = useDeleteEntry();
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const label = nameIn(name, lang);
  const [tab, setTab] = useState<Tab>("list");
  const [editing, setEditing] = useState(false);
  const color = catalog.colorFor(name);
  const own = catalog.custom.find((c) => c.name === name);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const diff = change(total, lastMonth);
  const isExpense = kind === "expense";
  const pct = budget ? (total / budget) * 100 : null;
  const back = `/categories${month ? `?m=${month}` : ""}`;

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

  // Transactions by day, newest first (rows already come that way).
  const byDay: { date: string; rows: TxRow[]; total: number }[] = [];
  for (const r of rows) {
    const last = byDay[byDay.length - 1];
    if (last?.date === r.occurred_on) {
      last.rows.push(r);
      last.total += r.amount;
    } else byDay.push({ date: r.occurred_on, rows: [r], total: r.amount });
  }

  const ring = 18;
  const headBtn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25";

  return (
    <div className="space-y-4 px-4 pb-6 pt-3.5">
      {/* Hero: the month against the limit */}
      <section
        className="-mx-4 -mt-3.5 rounded-b-4xl px-4 pb-14 pt-4 text-white"
        style={{ background: `color-mix(in oklab, ${color} 45%, #052e22)` }}
      >
        <div className="flex items-center justify-between">
          <Link href={back} aria-label={t("সব খাতে ফিরুন", "Back to categories")} className={headBtn}>
            <ArrowLeft className="h-4.5 w-4.5" />
          </Link>
          <span className="text-[13px] font-bold">{monthLabel}</span>
          {own ? (
            <button type="button" onClick={() => setEditing(true)} aria-label={t(`${name} বদলান`, `Edit ${label}`)} className={headBtn}>
              <Pencil className="h-4 w-4" />
            </button>
          ) : (
            <span className="h-10 w-10" aria-hidden="true" />
          )}
        </div>

        <div className="mt-3 flex flex-col items-center gap-2">
          <div className="relative h-44 w-44">
            <svg
              viewBox="0 0 42 42"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label={pct !== null ? t(`বাজেটের ${Math.round(pct)}% খরচ হয়েছে`, `${Math.round(pct)}% of budget spent`) : `${label}: ${money(total)}`}
            >
              <circle cx="21" cy="21" r={ring} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3.4" />
              {pct !== null && pct > 0 && (
                <circle
                  cx="21"
                  cy="21"
                  r={ring}
                  fill="none"
                  stroke={pct >= 100 ? "#fda4af" : pct >= 80 ? "#fcd34d" : "#6ee7b7"}
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray={`${Math.min(pct, 100)} 100`}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
              <span className="rounded-full bg-white p-0.5">
                <CatIcon name={name} size="lg" />
              </span>
              <h2 className="mt-1 max-w-32 truncate text-[15px] font-bold">{label}</h2>
              <p className="font-num text-2xl font-extrabold leading-tight">{money(total)}</p>
              {budget ? <p className="font-num text-[11px] text-white/70">/ {money(budget)}</p> : null}
            </div>
          </div>

          <p className="font-num flex flex-wrap items-center justify-center gap-x-1.5 text-[13px] text-white/80">
            {budget ? (
              total <= budget ? (
                <span>
                  {t("বাকি", "Left:")} <b className="text-white">{money(budget - total)}</b>
                </span>
              ) : (
                <span>
                  {lang === "en" ? (
                    <>
                      <b className="text-white">{money(total - budget)}</b> over the limit
                    </>
                  ) : (
                    <>
                      সীমার চেয়ে <b className="text-white">{money(total - budget)}</b> বেশি
                    </>
                  )}
                </span>
              )
            ) : (
              <span>{isExpense ? t("এই মাসে খরচ", "Spent this month") : t("এই মাসে আয়", "Earned this month")}</span>
            )}
            {diff !== null && Math.round(diff) !== 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5">
                  {t("গত মাসের চেয়ে", "vs last month")}
                  {diff < 0 ? <ArrowDownRight className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                  <b className="text-white">
                    {Math.abs(Math.round(diff))}% {diff < 0 ? t("কম", "less") : t("বেশি", "more")}
                  </b>
                </span>
              </>
            )}
          </p>
          {!budget && isExpense && (
            <Link
              href="/budget"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/25"
            >
              <Target className="h-3.5 w-3.5" /> {t("মাসিক বাজেট ঠিক করুন", "Set a monthly budget")}
            </Link>
          )}
        </div>
      </section>

      {/* Quick stats, overlapping the hero */}
      <div className="relative -mt-15 grid grid-cols-3 gap-2">
        <Stat icon={Hash} label={t("লেনদেন", "Transactions")} value={t(`${bn(rows.length)}টি`, bn(rows.length, lang))} />
        <Stat icon={Receipt} label={t("গড়", "Average")} value={money(rows.length ? total / rows.length : 0)} />
        <Stat icon={CalendarDays} label={t("দৈনিক গড়", "Daily average")} value={money(today ? total / today : 0)} />
      </div>

      <div role="tablist" aria-label={t("দেখুন", "View")} className="flex gap-1 rounded-2xl bg-slate-200/60 p-1">
        {(
          [
            ["list", <>{t("লেনদেন", "Transactions")} <span className="font-num">{bn(rows.length, lang)}</span></>],
            ["types", t("ধরন", "Types")],
            ["daily", t("দিনভিত্তিক", "Daily")],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex-1 rounded-xl py-2 text-[13px] transition ${
              tab === key ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-500 hover:text-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "list" &&
        (rows.length === 0 ? (
          <div className={`${CARD} p-8 text-center`}>
            <Receipt className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="text-xs font-bold text-slate-700">{t("এই মাসে এই খাতে কোনো লেনদেন নেই", "No transactions in this category this month")}</p>
          </div>
        ) : (
          <section className={`${CARD} space-y-3 px-4 py-3`}>
            {byDay.map((d) => (
              <div key={d.date}>
                <div className="font-num flex justify-between text-[11px] font-semibold text-slate-500">
                  <span>{shortDate(d.date, lang)}</span>
                  <span>{money(d.total)}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {d.rows.map((r) => {
                    const w = walletMeta(r.wallet);
                    const sub = catalog.subName(name, r.sub, lang);
                    const edit = () =>
                      openEntry(r.kind, {
                        id: r.id,
                        kind: r.kind,
                        amount: r.amount,
                        category: name,
                        sub: r.sub,
                        wallet: r.wallet,
                        date: r.occurred_on,
                        note: r.note ?? "",
                      });
                    return (
                      // Tap or push right to edit; push left to delete (still asked first).
                      <SwipeRow key={r.id} onEdit={edit} onDelete={() => deleteEntry(r.id)}>
                      <button
                        type="button"
                        onClick={edit}
                        className="group flex w-full items-center gap-3 py-2.5 text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-bold text-slate-900">{r.note || label}</p>
                          <span className="mt-0.5 flex items-center gap-1.5">
                            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${w.badge}`}>{walletLabel(w, lang)}</span>
                            {sub && <span className="truncate text-[11px] text-slate-500">{sub}</span>}
                          </span>
                        </div>
                        <span className={`font-num shrink-0 text-sm font-extrabold ${isExpense ? "text-rose-600" : "text-emerald-600"}`}>
                          {isExpense ? "-" : "+"}
                          {money(r.amount)}
                        </span>
                        <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-blue-600" aria-hidden="true" />
                      </button>
                      </SwipeRow>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        ))}

      {tab === "types" && (
        <section className={`${CARD} p-4`}>
          {types.length === 0 && unused.length === 0 && (
            <p className="py-4 text-center text-xs text-slate-500">{t("এই খাতে কোনো ধরন নেই", "This category has no types")}</p>
          )}
          {types.length > 0 && (
            <div className="space-y-3">
              {types.map(([id, s]) => (
                <div key={id ?? "none"}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-slate-700">
                      {catalog.subName(name, id, lang) ?? t("সাধারণ", "General")}{" "}
                      <span className="font-num text-[10px] font-normal text-slate-500">×{bn(s.count, lang)}</span>
                    </span>
                    <span className="font-num shrink-0 font-bold text-slate-900">
                      {money(s.total)}{" "}
                      <span className="text-[10px] font-normal text-slate-500">{Math.round((s.total / total) * 100)}%</span>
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
              <p className="mb-1.5 text-[10px] font-semibold text-slate-500">
                {isExpense ? t("এই মাসে খরচ হয়নি", "Nothing spent this month") : t("এই মাসে আয় হয়নি", "Nothing earned this month")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {unused.map((s) => (
                  <span key={s.id} className="rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-[10px] font-semibold text-slate-500">
                    {nameIn(s.name, lang)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {tab === "daily" && (
        <section className={`${CARD} p-4`}>
          <h3 className="mb-3 text-xs font-bold text-slate-800">
            {isExpense ? t("দিনভিত্তিক খরচ", "Daily spending") : t("দিনভিত্তিক আয়", "Daily income")}
          </h3>
          <div className="flex h-28 items-end gap-0.75" role="img" aria-label={t("দিনভিত্তিক চার্ট", "Daily chart")}>
            {daily.map((v, i) => (
              <div key={i} className="group relative flex h-full flex-1 items-end">
                <div
                  className="w-full rounded-t-sm transition-opacity group-hover:opacity-80"
                  style={{
                    height: v ? `${Math.max((v / peak) * 100, 6)}%` : "3px",
                    background: v ? color : i < today ? "var(--color-slate-200)" : "var(--color-slate-100)",
                  }}
                  title={v ? t(`${i + 1} তারিখ: ${money(v)}`, `Day ${i + 1}: ${money(v)}`) : undefined}
                />
              </div>
            ))}
          </div>
          <div className="font-num mt-1.5 flex justify-between text-[10px] text-slate-500">
            <span>{bn(1, lang)}</span>
            <span>{bn(Math.ceil(days / 2), lang)}</span>
            <span>{bn(days, lang)}</span>
          </div>
        </section>
      )}

      {editing && own && (
        <CategoryForm
          kind={own.kind}
          initial={own}
          onClose={() => setEditing(false)}
          onSaved={(_, message) => {
            setEditing(false);
            toast(message);
          }}
        />
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Hash; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-900/6 bg-white p-2.5 shadow-[0_4px_14px_rgba(15,23,42,.08)]">
      <Icon className="h-3.5 w-3.5 text-slate-400" />
      <p className="mt-1.5 text-[10px] font-semibold text-slate-500">{label}</p>
      <p className="font-num truncate text-xs font-extrabold text-slate-900">{value}</p>
    </div>
  );
}
