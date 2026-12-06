"use client";

import { SlidersHorizontal, Target, Wallet } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import { Sheet } from "@/components/Sheet";
import { parseAmountInput } from "@/lib/budget";
import { bn, money, taka } from "@/lib/format";
import { saveBudget, saveMonthlyBudget, saveSalary, type SaveBudgetResult } from "./actions";

export interface BudgetRow {
  name: string;
  color: string;
  budget: number | null;
  spent: number;
  lastMonth: number;
}

const STEP = 500;
const PRESETS = [2000, 5000, 10000];

export interface SalarySetting {
  amount: number | null;
  day: number | null;
}

const BRAND = "#12805a";
const CARD = "card-shadow rounded-2xl border border-slate-900/6 bg-white";

export default function BudgetClient({
  rows,
  monthLabel,
  daysLeft,
  monthlyBudget,
  totalSpent,
  lastTotalSpent,
  salary,
  settingsMissing,
}: {
  rows: BudgetRow[];
  monthLabel: string;
  daysLeft: number;
  monthlyBudget: number | null;
  totalSpent: number;
  lastTotalSpent: number;
  salary: SalarySetting;
  settingsMissing: boolean;
}) {
  const { toast } = useAppUI();
  const [editing, setEditing] = useState<BudgetRow | null>(null);
  const [editingTotal, setEditingTotal] = useState(false);
  const [editingSalary, setEditingSalary] = useState(false);
  const [editingAll, setEditingAll] = useState(false);

  const budgeted = rows
    .filter((r) => r.budget)
    .sort((a, b) => b.spent / b.budget! - a.spent / a.budget!);

  const catTotal = budgeted.reduce((s, r) => s + r.budget!, 0);
  const catUsed = budgeted.reduce((s, r) => s + r.spent, 0);

  // With a total budget, the summary covers every expense; otherwise the budgeted categories.
  const totalMode = monthlyBudget !== null;
  const total = totalMode ? monthlyBudget : catTotal;
  const used = totalMode ? totalSpent : catUsed;
  const left = total - used;
  const pct = total > 0 ? Math.round((used / total) * 100) : 0;

  const totalRow: BudgetRow = {
    name: "মাসের মোট বাজেট",
    color: BRAND,
    budget: monthlyBudget,
    spent: totalSpent,
    lastMonth: lastTotalSpent,
  };

  function saved(message: string) {
    setEditing(null);
    setEditingTotal(false);
    setEditingSalary(false);
    setEditingAll(false);
    toast(message);
  }

  return (
    <div className="space-y-4 px-4 pb-6 pt-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">মাসিক বাজেট সীমা</h2>
          <p className="text-xs text-slate-500">{monthLabel} · খরচ নিয়ন্ত্রণে খাতভিত্তিক বাজেট</p>
        </div>
        <button
          type="button"
          onClick={() => setEditingAll(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          বাজেট সেট
        </button>
      </div>

      {settingsMissing && (
        <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          মোট বাজেট আর বেতনের জন্য ডাটাবেস আপডেট বাকি: <b>npm run db:migrate</b> চালান।
        </p>
      )}

      <div className={`${CARD} space-y-2.5 p-4`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">{totalMode ? "সর্বমোট মাসিক বাজেট" : "খাতভিত্তিক বাজেটের মোট"}</span>
          <span className={`font-num text-xs font-extrabold ${pct >= 100 ? "text-rose-700" : pct >= 80 ? "text-amber-700" : "text-emerald-700"}`}>
            {pct}% ব্যবহৃত
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-2.5 rounded-full transition-all duration-500 ${
              pct >= 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-linear-to-r from-emerald-500 to-teal-600"
            }`}
            style={{ width: `${Math.min(pct, 100)}%` }}
          />
        </div>
        <div className="font-num flex items-center justify-between text-[11px] text-slate-500">
          <span>
            খরচ: <strong className="text-slate-900">{money(used)}</strong>
          </span>
          <span>
            মোট সীমা: <strong className="text-slate-900">{money(total)}</strong>
          </span>
        </div>
        {total > 0 && daysLeft > 0 && (
          <p className={`rounded-xl px-3 py-2 text-[11px] ${left > 0 ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
            {left > 0 ? (
              <>
                বাকি <b className="font-num">{money(left)}</b> · {bn(daysLeft)} দিনে দিনে{" "}
                <b className="font-num">{money(Math.floor(left / daysLeft))}</b> পর্যন্ত খরচ করা যায়
              </>
            ) : (
              <>
                সীমার চেয়ে <b className="font-num">{money(-left)}</b> বেশি খরচ হয়েছে
              </>
            )}
          </p>
        )}
        <button
          type="button"
          onClick={() => setEditingTotal(true)}
          disabled={settingsMissing}
          className="text-[11px] font-semibold text-emerald-700 hover:underline disabled:opacity-50"
        >
          {totalMode ? "মোট বাজেট বদলান" : "মাসের মোট বাজেট দিন"}
        </button>
      </div>

      <div className="space-y-2.5">
        {budgeted.length === 0 ? (
          <button
            type="button"
            onClick={() => setEditingAll(true)}
            className="w-full rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500"
          >
            এখনো কোনো খাতে সীমা দেওয়া নেই। <b className="text-emerald-700">বাজেট সেট</b> চেপে দিন, যেমন খাবারে ৫০০০।
          </button>
        ) : (
          budgeted.map((r) => {
            const lim = r.budget!;
            const p = Math.round((r.spent / lim) * 100);
            const level = p >= 100 ? "over" : p >= 80 ? "warn" : "ok";
            return (
              <button
                key={r.name}
                type="button"
                onClick={() => setEditing(r)}
                aria-label={`${r.name}: সীমা বদলান`}
                className={`${CARD} block w-full space-y-2 p-3.5 text-left`}
              >
                <span className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <CatIcon name={r.name} />
                    <span>
                      <span className="block text-xs font-bold text-slate-900">{r.name}</span>
                      <span className="font-num text-[10px] text-slate-400">বাকি আছে: {money(Math.max(0, lim - r.spent))}</span>
                    </span>
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      level === "over" ? "bg-rose-50 text-rose-700" : level === "warn" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {level === "over" ? "সীমা অতিক্রম!" : level === "warn" ? `সতর্কতা (${p}%)` : `নিরাপদ (${p}%)`}
                  </span>
                </span>
                <span className="block h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <span
                    className={`block h-2 rounded-full transition-all duration-500 ${
                      level === "over" ? "bg-rose-600" : level === "warn" ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${Math.min(100, p)}%` }}
                  />
                </span>
                <span className="font-num flex justify-between text-[11px] text-slate-500">
                  <span>
                    ব্যয়: <strong className="text-slate-800">{money(r.spent)}</strong>
                  </span>
                  <span>বাজেট: {money(lim)}</span>
                </span>
              </button>
            );
          })
        )}
      </div>

      <SalaryCard salary={salary} disabled={settingsMissing} onEdit={() => setEditingSalary(true)} />

      {editingAll && (
        <AllBudgetsSheet
          rows={rows}
          monthlyBudget={monthlyBudget}
          settingsMissing={settingsMissing}
          onClose={() => setEditingAll(false)}
          onSaved={saved}
        />
      )}

      {editing && (
        <EditSheet
          key={editing.name}
          row={editing}
          daysLeft={daysLeft}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}

      {editingTotal && (
        <EditSheet
          row={totalRow}
          daysLeft={daysLeft}
          step={1000}
          presets={[20000, 30000, 50000]}
          onSave={saveMonthlyBudget}
          onClose={() => setEditingTotal(false)}
          onSaved={saved}
        />
      )}

      {editingSalary && (
        <SalarySheet salary={salary} onClose={() => setEditingSalary(false)} onSaved={saved} />
      )}
    </div>
  );
}

/** The design's "মাসিক বাজেট নির্ধারণ" sheet: every limit in one form. */
function AllBudgetsSheet({
  rows,
  monthlyBudget,
  settingsMissing,
  onClose,
  onSaved,
}: {
  rows: BudgetRow[];
  monthlyBudget: number | null;
  settingsMissing: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [total, setTotal] = useState(monthlyBudget ? String(monthlyBudget) : "");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.name, r.budget ? String(r.budget) : ""])),
  );
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const read = (text: string) => {
    const v = parseAmountInput(text);
    return v === null ? null : Number.isFinite(v) && v >= 0 && v < 1e9 ? v || null : Number.NaN;
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const nextTotal = read(total);
    const changes = rows
      .map((r) => ({ name: r.name, before: r.budget, after: read(values[r.name] ?? "") }))
      .filter((c) => c.after !== c.before);
    if ((nextTotal !== null && Number.isNaN(nextTotal)) || changes.some((c) => c.after !== null && Number.isNaN(c.after))) {
      setError("শুধু সংখ্যা লিখুন, যেমন ৫০০০।");
      return;
    }
    setError("");
    startTransition(async () => {
      if (!settingsMissing && nextTotal !== monthlyBudget) {
        const res = await saveMonthlyBudget(nextTotal);
        if (!res.ok) return setError(res.message);
      }
      for (const c of changes) {
        const res = await saveBudget(c.name, c.after);
        if (!res.ok) return setError(`${c.name}: ${res.message}`);
      }
      onSaved("বাজেট আপডেট করা হয়েছে");
    });
  }

  const input =
    "font-num w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-6 pr-2 text-xs font-extrabold focus:border-emerald-500 focus:outline-hidden";

  return (
    <Sheet title="মাসিক বাজেট নির্ধারণ (৳)" onClose={onClose} tall={false}>
      <form onSubmit={submit} className="space-y-3 p-5">
        <div className="space-y-2.5">
          {!settingsMissing && (
            <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 p-2.5">
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <Target className="h-4 w-4" />
                </span>
                <span className="text-xs font-bold text-slate-800">মাসের মোট বাজেট</span>
              </span>
              <span className="relative w-28">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">৳</span>
                <input aria-label="মাসের মোট বাজেট" inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="নেই" className={input} />
              </span>
            </div>
          )}
          {rows.map((r) => (
            <div key={r.name} className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 p-2.5">
              <span className="flex items-center gap-2">
                <CatIcon name={r.name} />
                <span className="text-xs font-bold text-slate-800">{r.name}</span>
              </span>
              <span className="relative w-28">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">৳</span>
                <input
                  aria-label={`${r.name} বাজেট`}
                  inputMode="numeric"
                  value={values[r.name] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [r.name]: e.target.value }))}
                  placeholder="নেই"
                  className={input}
                />
              </span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-400">ঘর খালি রাখলে সেই সীমা থাকবে না।</p>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="mt-2 w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? "সংরক্ষণ হচ্ছে…" : "বাজেট সংরক্ষণ করুন"}
        </button>
      </form>
    </Sheet>
  );
}

function SalaryCard({
  salary,
  disabled,
  onEdit,
}: {
  salary: SalarySetting;
  disabled: boolean;
  onEdit: () => void;
}) {
  const on = salary.amount !== null && salary.day !== null;
  return (
    <section className={`${CARD} flex items-center gap-3 p-3.5`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
        <Wallet className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-xs font-bold text-slate-900">মাসিক বেতন</h3>
        <p className="text-[11px] leading-snug text-slate-500">
          {on
            ? `${money(salary.amount!)} · প্রতি মাসের ${bn(salary.day!)} তারিখে নিজে থেকে যোগ হয়`
            : "প্রতি মাসে একই বেতন হলে দিন, নিজে থেকে আয়ে যোগ হবে"}
        </p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        disabled={disabled}
        className="shrink-0 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
      >
        {on ? "বদলান" : "বেতন দিন"}
      </button>
    </section>
  );
}

function SalarySheet({
  salary,
  onClose,
  onSaved,
}: {
  salary: SalarySetting;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [text, setText] = useState(salary.amount ? String(salary.amount) : "");
  const [day, setDay] = useState(salary.day ?? 1);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const value = parseAmountInput(text);
  const amount = value !== null && !Number.isNaN(value) && value > 0 && value < 1e9 ? value : null;

  function save(next: number | null) {
    setError("");
    startTransition(async () => {
      const res = await saveSalary(next, day);
      if (res.ok) onSaved(res.message);
      else setError(res.message);
    });
  }

  return (
    <BudgetSheet title="মাসিক বেতন" subtitle="প্রতি মাসে এই দিনে আয় হিসেবে নিজে থেকে যোগ হবে" color={BRAND} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (amount === null) {
            setError(text.trim() ? "শুধু সংখ্যা লিখুন, যেমন ৪২০০০।" : "বেতনের অঙ্ক দিন।");
            return;
          }
          save(amount);
        }}
        className="flex flex-col gap-3.5"
      >
        <label className="flex h-16 items-center justify-center gap-1.5 rounded-2xl border-2 border-brand bg-background px-3">
          <span className="text-2xl text-muted">৳</span>
          <input
            autoFocus
            aria-label="মাসিক বেতন"
            inputMode="numeric"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="০"
            className="w-full min-w-0 bg-transparent text-center text-3xl font-bold outline-none"
          />
        </label>

        <label className="flex items-center justify-between gap-3 text-[15px]">
          <span>প্রতি মাসের কত তারিখে?</span>
          <select
            value={day}
            onChange={(e) => setDay(Number(e.target.value))}
            className="h-11 rounded-xl border border-line bg-background px-3 font-semibold outline-none focus:border-brand"
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {bn(d)} তারিখ
              </option>
            ))}
          </select>
        </label>
        {day > 28 && (
          <p className="-mt-2 text-xs text-muted">ছোট মাসে শেষ দিনে যোগ হবে।</p>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-[#c2432b]">
            {error}
          </p>
        )}

        <div className="flex gap-2.5">
          {salary.amount !== null && (
            <button
              type="button"
              disabled={pending}
              onClick={() => save(null)}
              className="min-h-12 flex-1 rounded-full border border-line font-semibold text-[#a33a20] disabled:opacity-60"
            >
              বন্ধ করুন
            </button>
          )}
          <button
            type="submit"
            disabled={pending}
            className="min-h-12 flex-[1.4] rounded-full bg-brand font-bold text-white disabled:opacity-60"
          >
            {pending ? "সেভ হচ্ছে…" : "সেভ করুন"}
          </button>
        </div>
      </form>
    </BudgetSheet>
  );
}

/** Edit sheets: the shared bottom sheet with a colour dot and a subtitle. */
function BudgetSheet({
  title,
  subtitle,
  color,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  color: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Sheet
      title={
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} />
          {title}
        </span>
      }
      onClose={onClose}
      tall={false}
    >
      <div className="flex flex-col gap-3.5 p-5">
        <p className="-mt-1 text-xs text-slate-500">{subtitle}</p>
        {children}
      </div>
    </Sheet>
  );
}

function EditSheet({
  row,
  daysLeft,
  step: stepSize = STEP,
  presets = PRESETS,
  onSave,
  onClose,
  onSaved,
}: {
  row: BudgetRow;
  daysLeft: number;
  step?: number;
  presets?: number[];
  /** Defaults to saving this category's budget. */
  onSave?: (amount: number | null) => Promise<SaveBudgetResult>;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [text, setText] = useState(row.budget ? String(row.budget) : "");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const value = parseAmountInput(text);
  const amount = value !== null && !Number.isNaN(value) && value > 0 && value < 1e9 ? value : null;
  const lastRounded = Math.round(row.lastMonth / 100) * 100;

  function step(delta: number) {
    const base = amount ?? 0;
    const next = Math.max(0, Math.round((base + delta) / stepSize) * stepSize);
    setText(next > 0 ? String(next) : "");
  }

  function save(amount: number | null) {
    setError("");
    startTransition(async () => {
      const res = onSave ? await onSave(amount) : await saveBudget(row.name, amount);
      if (res.ok) onSaved(onSave ? res.message : `${row.name}: ${res.message}`);
      else setError(res.message);
    });
  }

  const rest = amount !== null ? amount - row.spent : 0;

  return (
    <BudgetSheet
      title={row.name}
      subtitle={`এ মাসে খরচ ${taka(row.spent)}${row.lastMonth > 0 ? ` · গত মাসে ${taka(row.lastMonth)}` : ""}`}
      color={row.color}
      onClose={onClose}
    >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (amount === null) {
              setError(text.trim() ? "শুধু সংখ্যা লিখুন, যেমন ৫০০০।" : "সীমার অঙ্ক দিন।");
              return;
            }
            save(amount);
          }}
          className="flex flex-col gap-3.5"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => step(-stepSize)}
              aria-label={`${bn(stepSize)} টাকা কমান`}
              className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full border border-line"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M5 12h14" />
              </svg>
            </button>
            <label className="flex h-16 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl border-2 border-brand bg-background px-3">
              <span className="text-2xl text-muted">৳</span>
              <input
                autoFocus
                aria-label="মাসিক সীমা"
                inputMode="numeric"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="০"
                className="w-full min-w-0 bg-transparent text-center text-3xl font-bold outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => step(stepSize)}
              aria-label={`${bn(stepSize)} টাকা বাড়ান`}
              className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full border border-line"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {lastRounded > 0 && (
              <button
                type="button"
                onClick={() => setText(String(lastRounded))}
                className="min-h-10 rounded-full border border-brand bg-[#e3f1ea] px-3.5 text-sm font-semibold text-[#0d6446]"
              >
                গত মাসের মতো {taka(lastRounded)}
              </button>
            )}
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setText(String(p))}
                className="min-h-10 rounded-full border border-line px-3.5 text-sm"
              >
                {taka(p)}
              </button>
            ))}
          </div>

          {amount !== null && (
            <p
              className={`rounded-xl px-3 py-2 text-sm ${
                rest >= 0 ? "bg-[#eef6f1] text-[#0d6446]" : "bg-[#fdf0ed] text-[#a33a20]"
              }`}
            >
              {rest > 0 ? (
                <>
                  এই সীমায় <b>{taka(rest)}</b> বাকি থাকবে{daysLeft > 0 && <>, দিনে প্রায় {taka(Math.floor(rest / daysLeft))}</>}
                </>
              ) : rest === 0 ? (
                "এই সীমার পুরোটা এর মধ্যেই খরচ হয়ে গেছে"
              ) : (
                <>
                  এই সীমার চেয়ে এর মধ্যেই <b>{taka(-rest)}</b> বেশি খরচ হয়ে গেছে
                </>
              )}
            </p>
          )}

          {error && (
            <p role="alert" className="text-sm font-semibold text-[#c2432b]">
              {error}
            </p>
          )}

          <div className="flex gap-2.5">
            {row.budget !== null && (
              <button
                type="button"
                disabled={pending}
                onClick={() => save(null)}
                className="min-h-12 flex-1 rounded-full border border-line font-semibold text-[#a33a20] disabled:opacity-60"
              >
                সীমা তুলে দিন
              </button>
            )}
            <button
              type="submit"
              disabled={pending}
              className="min-h-12 flex-[1.4] rounded-full bg-brand font-bold text-white disabled:opacity-60"
            >
              {pending ? "সেভ হচ্ছে…" : "সেভ করুন"}
            </button>
          </div>
        </form>
    </BudgetSheet>
  );
}
