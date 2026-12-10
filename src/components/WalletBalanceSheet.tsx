"use client";

import { useState, useTransition } from "react";
import { setWalletBalances, type WalletBalanceInput } from "@/app/[lang]/(app)/wallet-actions";
import { parseAmountInput } from "@/lib/budget";
import type { WalletTotals } from "@/lib/queries";
import { WALLETS, walletLabel } from "@/lib/wallets";
import { useAppUI } from "./AppUI";
import { useLang, useT } from "./LangProvider";
import { Sheet } from "./Sheet";
import WalletIcon from "./WalletIcon";

/** "How much is in each wallet right now?" From then on, every entry and transfer moves it. */
export default function WalletBalanceSheet({ totals, onClose }: { totals: WalletTotals; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(WALLETS.map((w) => [w.id, totals[w.id] === undefined ? "" : String(totals[w.id])])),
  );
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const input: WalletBalanceInput[] = [];
    for (const w of WALLETS) {
      const raw = values[w.id].trim();
      // A minus sign is allowed: a bank account can be overdrawn.
      const negative = raw.startsWith("-");
      const n = parseAmountInput(negative ? raw.slice(1) : raw);
      if (n !== null && !Number.isFinite(n)) {
        return setError(t(`${walletLabel(w, lang)}: অঙ্কটি ঠিক নয়`, `${walletLabel(w, lang)}: enter a valid amount`));
      }
      input.push({ wallet: w.id, amount: n === null ? null : negative ? -n : n });
    }
    start(async () => {
      const res = await setWalletBalances(input);
      if (!res.ok) return setError(res.message);
      onClose();
      toast(res.message);
    });
  }

  return (
    <Sheet title={t("ওয়ালেটে এখন কত আছে?", "How much is in each wallet now?")} onClose={onClose} tall={false}>
      <form onSubmit={save} className="space-y-3 p-5">
        <p className="text-xs leading-relaxed text-slate-500">
          {t(
            "এখন যা আছে লিখুন। এরপর যত হিসাব আর ট্রান্সফার যোগ করবেন, ব্যালেন্স নিজে থেকে বদলাবে। যে ওয়ালেট ব্যবহার করেন না সেটা খালি রাখুন।",
            "Enter what each wallet holds now. Every entry and transfer you add from now on updates it. Leave a wallet empty if you don't use it.",
          )}
        </p>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl ring-1 ring-slate-100">
          {WALLETS.map((w) => (
            <label key={w.id} htmlFor={`bal-${w.id}`} className="flex items-center gap-3 px-3.5 py-2.5">
              <WalletIcon id={w.id} />
              <span className="flex-1 text-sm font-bold text-slate-800">{walletLabel(w, lang)}</span>
              <span className="text-sm text-slate-400">৳</span>
              <input
                id={`bal-${w.id}`}
                inputMode="decimal"
                value={values[w.id]}
                onChange={(e) => setValues((v) => ({ ...v, [w.id]: e.target.value }))}
                placeholder={t("খালি", "Empty")}
                className="font-num w-28 rounded-lg bg-slate-50 px-2.5 py-1.5 text-right text-sm font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
              />
            </label>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-center text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? t("একটু অপেক্ষা…", "One moment…") : t("সেভ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}
