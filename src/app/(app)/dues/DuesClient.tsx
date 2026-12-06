"use client";

import { ArrowDownCircle, ArrowLeft, ArrowUpCircle, Check, CheckCircle, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { money, shortDate } from "@/lib/format";
import type { DebtRow } from "@/lib/queries";
import { deleteDebtById, setDebtSettled } from "../entry-actions";

type Debt = DebtRow & { settled: boolean };
type Filter = "all" | "lent" | "borrowed";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "সব বাকি" },
  { key: "lent", label: "পাবো (Lent)" },
  { key: "borrowed", label: "দেবো (Borrowed)" },
];

export default function DuesClient({ debts }: { debts: Debt[] }) {
  const { openEntry, toast, confirm } = useAppUI();
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, start] = useTransition();

  const open = debts.filter((d) => !d.settled);
  const lent = open.filter((d) => d.direction === "lent");
  const borrowed = open.filter((d) => d.direction === "borrowed");
  const sum = (l: Debt[]) => l.reduce((s, d) => s + d.amount, 0);
  const people = (l: Debt[]) => new Set(l.map((d) => d.person)).size;

  const list = debts.filter((d) => filter === "all" || d.direction === filter);

  function settle(d: Debt, settled: boolean) {
    start(async () => {
      const res = await setDebtSettled(d.id, settled);
      toast(res.ok && settled ? `${d.person}-এর হিসাব পরিশোধিত হয়েছে` : res.message);
    });
  }

  function remove(d: Debt) {
    confirm({
      title: "মুছে ফেলবেন?",
      message: `${d.person}-এর ${money(d.amount)} হিসাবটি মুছে যাবে।`,
      confirmLabel: "হ্যাঁ, মুছুন",
      onConfirm: async () => {
        const res = await deleteDebtById(d.id);
        toast(res.message);
      },
    });
  }

  return (
    <div className="space-y-4 px-4 pb-6 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> হোম
      </Link>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">বাকি ও পাওনার হিসাব</h2>
          <p className="text-xs text-slate-500">ধার দেওয়া (পাবো) ও নেওয়ার (দেবো) তালিকা</p>
        </div>
        <button
          type="button"
          onClick={() => openEntry("due")}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          নতুন বাকি
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/90 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
            <ArrowDownCircle className="h-4 w-4" />
            মোট পাবো (Receivable)
          </div>
          <div className="font-num mt-1 text-xl font-extrabold text-emerald-800">{money(sum(lent))}</div>
          <span className="text-[11px] text-emerald-600">{people(lent)} জনের কাছে পাওনা</span>
        </div>
        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/90 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
            <ArrowUpCircle className="h-4 w-4" />
            মোট দেবো (Payable)
          </div>
          <div className="font-num mt-1 text-xl font-extrabold text-rose-800">{money(sum(borrowed))}</div>
          <span className="text-[11px] text-rose-600">{people(borrowed)} জনকে পরিশোধযোগ্য</span>
        </div>
      </div>

      <div className="flex gap-1.5 rounded-xl bg-slate-200/70 p-1" role="group" aria-label="ফিল্টার">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${filter === f.key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {list.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/70 bg-white p-8 text-center text-xs text-slate-400">
            কোনো বাকি বা পাওনার তথ্য নেই।
          </div>
        ) : (
          list.map((d) => {
            const isLent = d.direction === "lent";
            const tone = isLent ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700";
            return (
              <div
                key={d.id}
                className={`card-shadow flex items-center justify-between gap-2.5 rounded-2xl border bg-white p-3.5 ${
                  d.settled ? "border-slate-100 opacity-65" : "border-slate-900/6"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-bold ${tone}`} aria-hidden="true">
                    {[...d.person][0]}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`truncate text-xs font-bold text-slate-900 ${d.settled ? "line-through" : ""}`}>{d.person}</span>
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${tone}`}>{isLent ? "পাবো" : "দেবো"}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {d.note || "ধার/বাকি"} • <span className="font-num">{shortDate(d.occurred_on)}</span>
                    </p>
                    <div className="mt-1 flex gap-2.5">
                      <Link href={`/entries/debt-edit?id=${d.id}`} className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400 hover:text-blue-600">
                        <Pencil className="h-3 w-3" /> এডিট
                      </Link>
                      <button type="button" onClick={() => remove(d)} className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400 hover:text-rose-600">
                        <Trash2 className="h-3 w-3" /> মুছুন
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className={`font-num text-xs font-extrabold ${isLent ? "text-emerald-600" : "text-rose-600"}`}>{money(d.amount)}</span>
                  {d.settled ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => settle(d, false)}
                      title="আবার চালু করুন"
                      aria-label={`${d.person}: পরিশোধিত, আবার চালু করুন`}
                      className="group inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500"
                    >
                      <Check className="h-3 w-3 group-hover:hidden" />
                      <RotateCcw className="hidden h-3 w-3 group-hover:block" />
                      পরিশোধিত
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => settle(d, true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle className="h-3 w-3" /> পরিশোধিত
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
