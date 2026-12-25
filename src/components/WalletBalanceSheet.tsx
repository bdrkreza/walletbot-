"use client";

import LineInput from "@/components/LineInput";
import { useState, useTransition } from "react";
import type { WalletBalanceInput } from "@/app/[lang]/(app)/wallet-actions";
import { runOrKeep } from "@/lib/offline-run";
import { parseAmountInput } from "@/lib/budget";
import type { WalletTotals } from "@/lib/queries";
import { WALLETS, walletLabel } from "@/lib/wallets";
import { useAppUI } from "./AppUI";
import { useLang, useT } from "./LangProvider";
import { Sheet } from "./Sheet";
import WalletIcon from "./WalletIcon";

const field =
  "font-num w-24 rounded-lg bg-slate-50 px-2.5 py-1.5 text-right text-sm font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

/** A typed amount: null when empty, NaN when not a number; a leading minus is kept (overdrawn bank). */
function readAmount(raw: string, allowNegative: boolean): number | null {
  const v = raw.trim();
  const negative = allowNegative && v.startsWith("-");
  const n = parseAmountInput(negative ? v.slice(1) : v);
  return n === null ? null : negative ? -n : n;
}

/**
 * "How much is in each wallet right now?" From then on, every entry and transfer moves it.
 * Also the amount under which a wallet shows a low-balance warning.
 */
export default function WalletBalanceSheet({ totals, lows, onClose }: { totals: WalletTotals; lows: WalletTotals; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const shown = (n: number | undefined) => (n === undefined ? "" : String(n));
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(WALLETS.map((w) => [w.id, shown(totals[w.id])])));
  const [limits, setLimits] = useState<Record<string, string>>(() => Object.fromEntries(WALLETS.map((w) => [w.id, shown(lows[w.id])])));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const input: WalletBalanceInput[] = [];
    for (const w of WALLETS) {
      const name = walletLabel(w, lang);
      const amount = readAmount(values[w.id], true);
      const low = readAmount(limits[w.id], false);
      if (amount !== null && !Number.isFinite(amount)) return setError(t(`${name}: অঙ্কটি ঠিক নয়`, `${name}: enter a valid amount`));
      if (low !== null && !Number.isFinite(low)) return setError(t(`${name}: সতর্কতার অঙ্কটি ঠিক নয়`, `${name}: enter a valid warning amount`));
      if (amount === null && low !== null) return setError(t(`${name}: আগে ব্যালেন্স দিন`, `${name}: enter its balance first`));
      input.push({ wallet: w.id, amount, low, changed: values[w.id].trim() !== shown(totals[w.id]) });
    }
    start(async () => {
      const res = await runOrKeep("setWalletBalances", [input], t, { label: t("ওয়ালেটের ব্যালেন্স", "Wallet balances"), done: t("ওয়ালেটের ব্যালেন্স সেভ হয়েছে", "Wallet balances saved") });
      if (!res.ok) return setError(res.message);
      onClose();
      toast(res.message);
    });
  }

  return (
    <Sheet title={t("ওয়ালেটে এখন কত আছে?", "How much is in each wallet now?")} onClose={onClose} tall={false}>
      <form autoComplete="off" onSubmit={save} className="space-y-3 p-5">
        <p className="text-xs leading-relaxed text-slate-500">
          {t(
            "এখন যা আছে লিখুন। এরপর যত হিসাব আর ট্রান্সফার যোগ করবেন, ব্যালেন্স নিজে থেকে বদলাবে। যে ওয়ালেট ব্যবহার করেন না সেটা খালি রাখুন। \"সতর্কতা\"-র অঙ্কের নিচে নামলে জানাবে।",
            "Enter what each wallet holds now. Every entry and transfer you add from now on updates it. Leave a wallet empty if you don't use it. You'll be warned when it drops below the \"Warn under\" amount.",
          )}
        </p>
        <div className="overflow-hidden rounded-2xl ring-1 ring-slate-100">
          <div className="flex items-center gap-2 bg-slate-50 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span className="flex-1">{t("ওয়ালেট", "Wallet")}</span>
            <span className="w-24 text-right">{t("এখন আছে", "Has now")}</span>
            <span className="w-24 text-right">{t("সতর্কতা", "Warn under")}</span>
          </div>
          <div className="divide-y divide-slate-100">
            {WALLETS.map((w) => (
              <div key={w.id} className="flex items-center gap-2 px-3.5 py-2.5">
                <WalletIcon id={w.id} size="sm" />
                <label htmlFor={`bal-${w.id}`} className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">
                  {walletLabel(w, lang)}
                </label>
                <LineInput
                  id={`bal-${w.id}`}
                  inputMode="decimal"
                  value={values[w.id]}
                  onChange={(e) => setValues((v) => ({ ...v, [w.id]: e.target.value }))}
                  placeholder={t("খালি", "Empty")}
                  className={field}
                />
                <LineInput
                  inputMode="decimal"
                  aria-label={t(`${walletLabel(w, lang)}: কত টাকার নিচে নামলে সতর্ক করবে`, `${walletLabel(w, lang)}: warn when it drops below`)}
                  value={limits[w.id]}
                  onChange={(e) => setLimits((v) => ({ ...v, [w.id]: e.target.value }))}
                  placeholder={t("নেই", "None")}
                  className={field}
                />
              </div>
            ))}
          </div>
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
