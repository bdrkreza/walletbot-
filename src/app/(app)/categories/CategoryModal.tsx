"use client";

import { ArrowDownRight, ArrowUpRight, Maximize2, Plus, Target, X } from "lucide-react";
import Link from "next/link";
import { useAppUI } from "@/components/AppUI";
import { useCatalog } from "@/components/CatalogProvider";
import CatIcon from "@/components/CatIcon";
import { Modal } from "@/components/Sheet";
import type { Kind } from "@/lib/categories";
import { change, type CategoryStat } from "@/lib/category-stats";
import { bn, money, shortDate } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { walletMeta } from "@/lib/wallets";

/** How the month stands against the category's limit. */
const LEVEL = {
  ok: { ring: "#059669", text: "text-emerald-700", label: "বাজেটের মধ্যে" },
  warn: { ring: "#d97706", text: "text-amber-700", label: "সীমার কাছাকাছি" },
  over: { ring: "#e11d48", text: "text-rose-700", label: "বাজেট ছাড়িয়েছে" },
};

/** A category's month at a glance, over the categories page; the full page is one tap away. */
export default function CategoryModal({
  name,
  kind,
  stat,
  kindTotal,
  recent,
  monthLabel,
  href,
  onClose,
}: {
  name: string;
  kind: Kind;
  stat?: CategoryStat;
  /** All of the kind's money this month, for a share when there is no limit. */
  kindTotal: number;
  /** This month's latest transactions in the category, newest first. */
  recent: TxRow[];
  monthLabel: string;
  /** The category's full page. */
  href: string;
  onClose: () => void;
}) {
  const { openEntry } = useAppUI();
  const catalog = useCatalog();
  const isExpense = kind === "expense";
  const total = stat?.total ?? 0;
  const count = stat?.count ?? 0;
  const last = stat?.lastMonth ?? 0;
  const budget = isExpense ? (stat?.budget ?? null) : null;
  const diff = change(total, last);

  const pct = budget ? (total / budget) * 100 : kindTotal ? (total / kindTotal) * 100 : 0;
  const level = budget ? LEVEL[pct >= 100 ? "over" : pct >= 80 ? "warn" : "ok"] : null;
  const ringColor = level?.ring ?? catalog.colorFor(name);
  const r = 17;

  return (
    <Modal label={name} onClose={onClose}>
      <div className="space-y-3.5">
        <div className="flex items-center gap-3">
          <CatIcon name={name} size="xl" />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-extrabold leading-tight text-slate-900">{name}</h3>
            <p className="text-xs text-slate-500">
              {monthLabel} · <span className="font-num">{bn(count)}</span>টি লেনদেন
            </p>
          </div>
          <Link
            href={href}
            aria-label="পুরো পাতায় খুলুন"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200"
          >
            <Maximize2 className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="card-shadow flex items-center gap-4 rounded-3xl border border-slate-900/6 bg-white px-4 py-3.5">
          <div className="relative h-19 w-19 shrink-0">
            <svg
              viewBox="0 0 42 42"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label={budget ? `বাজেটের ${Math.round(pct)}% খরচ হয়েছে` : `মোট ${isExpense ? "ব্যয়ের" : "আয়ের"} ${Math.round(pct)}%`}
            >
              <circle cx="21" cy="21" r={r} fill="none" stroke="#eef2f1" strokeWidth="5" />
              {pct > 0 && (
                <circle
                  cx="21"
                  cy="21"
                  r={r}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="5"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray={`${Math.min(pct, 100)} 100`}
                />
              )}
            </svg>
            <span className="font-num absolute inset-0 flex items-center justify-center text-base font-extrabold text-slate-900">
              {Math.round(pct)}%
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[13px] text-slate-600">
              {level ? (
                <>
                  এ মাসে চলছে <b className={level.text}>{level.label}</b>
                </>
              ) : (
                <>
                  মোট {isExpense ? "ব্যয়ের" : "আয়ের"} <b className="text-slate-800">অংশ</b>
                </>
              )}
            </p>
            <p className="font-num whitespace-nowrap text-[22px] font-extrabold leading-tight text-slate-900">
              {money(total)}
              {budget ? <span className="font-semibold text-slate-500"> / {budget.toLocaleString("en-IN")}</span> : null}
            </p>
            {!budget && isExpense && (
              <Link href="/budget" className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline">
                <Target className="h-3.5 w-3.5" /> বাজেট ঠিক করুন
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
          <span>
            গত মাসে <b className="font-num text-slate-900">{last ? money(last) : "কিছু ছিল না"}</b>
          </span>
          {diff !== null && Math.round(diff) !== 0 && (
            <span
              className={`font-num inline-flex items-center gap-0.5 font-bold ${
                // Spending less is good news; earning less is not.
                diff < 0 === isExpense ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {diff < 0 ? <ArrowDownRight className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
              {Math.abs(Math.round(diff))}% {diff < 0 ? "কম" : "বেশি"}
            </span>
          )}
        </div>

        <section>
          <h4 className="text-[13px] font-bold text-slate-900">সাম্প্রতিক</h4>
          {recent.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">এই মাসে এই খাতে কোনো লেনদেন নেই</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent.map((t) => {
                const sub = catalog.subName(name, t.sub);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      openEntry(t.kind, {
                        id: t.id,
                        kind: t.kind,
                        amount: t.amount,
                        category: name,
                        sub: t.sub,
                        wallet: t.wallet,
                        date: t.occurred_on,
                        note: t.note ?? "",
                      });
                    }}
                    className="flex w-full items-center gap-3 py-2.5 text-left"
                  >
                    <span className="font-num flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-100 leading-none text-slate-700">
                      <span className="text-sm font-extrabold">{Number(t.occurred_on.slice(8, 10))}</span>
                      <span className="mt-0.5 text-[9px] font-semibold text-slate-500">{shortDate(t.occurred_on).split(" ")[1]}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-bold text-slate-900">{t.note || name}</span>
                      <span className="block truncate text-[11px] text-slate-500">
                        {[sub, walletMeta(t.wallet).label].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="font-num shrink-0 text-sm font-extrabold text-slate-900">{money(t.amount)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex gap-2">
          <Link
            href={href}
            className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-slate-100 text-sm font-bold text-slate-900 transition hover:bg-slate-200"
          >
            সব লেনদেন
          </Link>
          <button
            type="button"
            onClick={() => {
              onClose();
              openEntry(kind);
            }}
            className="flex min-h-12 flex-[1.3] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 text-sm font-bold text-white transition hover:bg-emerald-700"
          >
            <Plus className="h-4.5 w-4.5" strokeWidth={2.4} />
            নতুন হিসাব
          </button>
        </div>
      </div>
    </Modal>
  );
}
