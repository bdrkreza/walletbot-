"use client";

import { useState, useTransition } from "react";
import { budgetStatus, parseAmountInput } from "@/lib/budget";
import { bn, taka } from "@/lib/format";
import { saveBudget } from "./actions";

export interface BudgetRow {
  name: string;
  color: string;
  budget: number | null;
  spent: number;
  lastMonth: number;
}

const STEP = 500;
const PRESETS = [2000, 5000, 10000];

export default function BudgetClient({
  rows,
  monthLabel,
  daysLeft,
}: {
  rows: BudgetRow[];
  monthLabel: string;
  daysLeft: number;
}) {
  const [editing, setEditing] = useState<BudgetRow | null>(null);
  const [notice, setNotice] = useState("");

  const budgeted = rows
    .filter((r) => r.budget)
    .sort((a, b) => b.spent / b.budget! - a.spent / a.budget!);
  const unset = rows.filter((r) => !r.budget);

  const total = budgeted.reduce((s, r) => s + r.budget!, 0);
  const used = budgeted.reduce((s, r) => s + r.spent, 0);
  const left = total - used;
  const pct = total > 0 ? Math.round((used / total) * 100) : 0;

  return (
    <main className="flex flex-col gap-3 px-4 py-5">
      <header className="px-1">
        <p className="text-sm text-muted">{monthLabel}</p>
        <h1 className="text-2xl font-bold leading-tight">মাসিক বাজেট</h1>
        <p className="mt-0.5 text-sm text-muted">ক্যাটাগরিতে চাপ দিয়ে সীমা দিন বা বদলান</p>
      </header>

      {notice && (
        <p role="status" className="rounded-2xl bg-[#eef6f1] px-4 py-2 text-sm font-semibold text-[#0d6446]">
          {notice}
        </p>
      )}

      {budgeted.length > 0 ? (
        <>
          <section className="rounded-3xl border border-line bg-card p-4">
            <p className="text-sm text-muted">{left >= 0 ? "এ মাসে বাকি আছে" : "এ মাসে সীমার চেয়ে বেশি খরচ"}</p>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <p className={`text-3xl font-bold ${left >= 0 ? "text-brand" : "text-[#a33a20]"}`}>
                {taka(Math.abs(left))}
              </p>
              <p className="text-sm text-muted">{taka(total)} এর মধ্যে</p>
            </div>
            <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.min(pct, 100)}%`, background: budgetStatus(used, total).color }}
              />
            </div>
            <div className="mt-2 flex justify-between text-sm text-muted">
              <span>
                খরচ {taka(used)} ({bn(pct)}%)
              </span>
              <span>{bn(daysLeft)} দিন বাকি</span>
            </div>
            {left > 0 && (
              <p className="mt-2.5 rounded-xl bg-[#eef6f1] px-3 py-2 text-sm text-[#0d6446]">
                দিনে <b>{taka(Math.floor(left / daysLeft))}</b> পর্যন্ত খরচ করলে মাস চলে যাবে
              </p>
            )}
          </section>

          <ul className="rounded-3xl border border-line bg-card px-4 py-1">
            {budgeted.map((r) => {
              const s = budgetStatus(r.spent, r.budget!);
              const rest = r.budget! - r.spent;
              return (
                <li key={r.name} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setEditing(r)}
                    className="block w-full py-2.5 text-left"
                    aria-label={`${r.name}: সীমা বদলান`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                      <span className="flex-1 font-semibold">{r.name}</span>
                      <span className="text-sm">
                        <b>{taka(r.spent)}</b> <span className="text-muted">/ {bn(r.budget!)}</span>
                      </span>
                    </span>
                    <span className="mt-2 block h-1.5 rounded-full bg-line">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${Math.min(s.pct, 100)}%`, background: s.color }}
                      />
                    </span>
                    <span
                      className={`mt-1 block text-xs ${s.level === "ok" ? "text-muted" : "font-semibold"}`}
                      style={s.level === "ok" ? undefined : { color: s.text }}
                    >
                      {rest < 0
                        ? `${taka(-rest)} বেশি খরচ হয়েছে`
                        : s.level === "warn"
                          ? `প্রায় শেষ · ${taka(rest)} বাকি`
                          : rest === 0
                            ? "পুরো সীমা খরচ হয়েছে"
                            : `${taka(rest)} বাকি`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="rounded-3xl border border-dashed border-line px-4 py-6 text-center text-muted">
          এখনো কোনো বাজেট দেওয়া নেই। নিচের একটা ক্যাটাগরিতে চাপ দিয়ে মাসের সীমা দিন।
        </p>
      )}

      {unset.length > 0 && (
        <section className="px-1">
          <h2 className="mb-1.5 text-sm text-muted">বাজেট দেওয়া নেই</h2>
          <div className="flex flex-wrap gap-1.5">
            {unset.map((r) => (
              <button
                key={r.name}
                type="button"
                onClick={() => setEditing(r)}
                className="min-h-10 rounded-full border border-dashed border-[#b9c6bc] px-3 text-sm"
              >
                + {r.name}
                {r.spent > 0 && <span className="text-muted"> (খরচ {taka(r.spent)})</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      {editing && (
        <EditSheet
          key={editing.name}
          row={editing}
          daysLeft={daysLeft}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            setNotice(message);
          }}
        />
      )}
    </main>
  );
}

function EditSheet({
  row,
  daysLeft,
  onClose,
  onSaved,
}: {
  row: BudgetRow;
  daysLeft: number;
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
    const next = Math.max(0, Math.round((base + delta) / STEP) * STEP);
    setText(next > 0 ? String(next) : "");
  }

  function save(amount: number | null) {
    setError("");
    startTransition(async () => {
      const res = await saveBudget(row.name, amount);
      if (res.ok) onSaved(`${row.name}: ${res.message}`);
      else setError(res.message);
    });
  }

  const rest = amount !== null ? amount - row.spent : 0;

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center">
      <button
        type="button"
        aria-label="বন্ধ করুন"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-[rgba(15,25,20,0.45)]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="budget-sheet-title"
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
        className="relative flex w-full max-w-md flex-col gap-3.5 rounded-t-[28px] bg-card px-5 pb-6 pt-2.5"
      >
        <span className="mx-auto h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <div className="flex items-center gap-3">
          <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: row.color }} />
          <div className="min-w-0 flex-1">
            <h2 id="budget-sheet-title" className="text-lg font-bold">
              {row.name}
            </h2>
            <p className="text-sm text-muted">
              এ মাসে খরচ {taka(row.spent)}
              {row.lastMonth > 0 && ` · গত মাসে ${taka(row.lastMonth)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-background"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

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
              onClick={() => step(-STEP)}
              aria-label={`${bn(STEP)} টাকা কমান`}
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
              onClick={() => step(STEP)}
              aria-label={`${bn(STEP)} টাকা বাড়ান`}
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
            {PRESETS.map((p) => (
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
                  এই সীমায় <b>{taka(rest)}</b> বাকি থাকবে, দিনে প্রায় {taka(Math.floor(rest / daysLeft))}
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
      </div>
    </div>
  );
}
