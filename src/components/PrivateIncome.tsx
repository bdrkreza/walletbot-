"use client";

import { Eye, LockKeyhole } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { incomeHidden, revealIncome, subscribePrivateIncome } from "@/lib/private-income";
import { useT } from "./LangProvider";

/** True while income is to stay hidden ("আয় গোপন" on, and not asked for since the app was opened). */
export function useIncomeHidden() {
  return useSyncExternalStore(subscribePrivateIncome, incomeHidden, () => false);
}

/** An income amount: dots while income is hidden. */
export function IncomeAmount({ children }: { children: ReactNode }) {
  return useIncomeHidden() ? "৳ •••••" : children;
}

/** Stands where income would be while it is hidden: says so, and offers to show it. */
export function IncomeLocked({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <div className={`flex flex-col items-center gap-2 rounded-3xl border border-slate-200 bg-white px-4 py-8 text-center ${className}`}>
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-600" aria-hidden="true">
        <LockKeyhole className="h-5 w-5" />
      </span>
      <p className="text-sm font-bold text-slate-900">{t("আয় লুকানো আছে", "Income is hidden")}</p>
      <p className="text-xs text-slate-600">{t("অ্যাপ থেকে বের হলে আবার লুকিয়ে যাবে।", "It hides again when you leave the app.")}</p>
      <ShowIncome className="mt-1" />
    </div>
  );
}

/** The button that shows income (through the app lock, when one is set). */
export function ShowIncome({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={revealIncome}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-bold text-white transition active:scale-[0.98] ${className}`}
    >
      <Eye className="h-4 w-4" aria-hidden="true" />
      {t("আয় দেখান", "Show income")}
    </button>
  );
}

/** A whole screen about income (the printed report): shown only once income is asked for. */
export function IncomeGate({ children }: { children: ReactNode }) {
  return useIncomeHidden() ? <IncomeLocked className="m-4" /> : children;
}
