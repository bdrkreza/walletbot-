"use client";

import { useActionState } from "react";
import { budgetStatus } from "@/lib/budget";
import { taka } from "@/lib/format";
import { saveBudgets, type BudgetState } from "./actions";

export interface BudgetRow {
  name: string;
  color: string;
  budget: number | null;
  spent: number;
}

const initial: BudgetState = { status: "idle", message: "" };

export default function BudgetForm({ rows }: { rows: BudgetRow[] }) {
  const [state, action, pending] = useActionState(saveBudgets, initial);

  return (
    <form action={action} className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => {
          const s = r.budget ? budgetStatus(r.spent, r.budget) : null;
          return (
            <li key={r.name} className="rounded-3xl border border-line bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={`budget-${i}`} className="flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-full" style={{ background: r.color }} />
                  {r.name}
                </label>
                <div className="flex h-11 w-36 items-center rounded-full border border-line bg-background px-4 focus-within:border-brand">
                  <span className="text-muted">৳</span>
                  <input
                    id={`budget-${i}`}
                    name={`budget-${i}`}
                    type="text"
                    inputMode="numeric"
                    defaultValue={r.budget ?? ""}
                    placeholder="নেই"
                    className="ml-2 w-full min-w-0 bg-transparent text-right font-semibold outline-none"
                  />
                </div>
              </div>

              <p className="mt-2 text-xs text-muted">এ মাসে খরচ {taka(r.spent)}</p>
              {s && r.budget ? (
                <div className="mt-2">
                  <div className="h-2 rounded-full bg-line">
                    <div
                      className="h-2 rounded-full"
                      style={{ width: `${Math.min(s.pct, 100)}%`, background: s.color }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs font-semibold" style={{ color: s.text }}>
                    {s.label}
                  </p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {state.status !== "idle" && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm font-semibold ${
            state.status === "error" ? "text-[#c2432b]" : "text-brand"
          }`}
        >
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-full bg-brand font-bold text-white disabled:opacity-60"
      >
        {pending ? "সেভ হচ্ছে…" : "বাজেট সেভ করুন"}
      </button>
    </form>
  );
}
