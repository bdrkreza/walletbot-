"use client";

import { Sparkles, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { bn, money } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import { runOrKeep } from "@/lib/offline-run";
import type { Recurring } from "@/lib/recurring";
import { covered, type Repeat } from "@/lib/repeats";
import { walletLabel, walletMeta } from "@/lib/wallets";

const HIDDEN = "walletbot:repeats-hidden";

// The ones put away with "না", read the way React wants an outside value.
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function hiddenRaw() {
  try {
    return localStorage.getItem(HIDDEN) ?? "[]";
  } catch {
    return "[]";
  }
}
function hiddenKeys(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((k) => typeof k === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Spending that comes every month and no repeating entry covers yet (lib/repeats), each one
 * made a repeating entry in one tap, or put away for good. How much they come to in a year is
 * on top: small monthly bills are easy to forget.
 */
export default function RepeatFinder({ repeats, items }: { repeats: Repeat[]; items: Recurring[] }) {
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const raw = useSyncExternalStore(subscribe, hiddenRaw, () => "[]");
  const [busy, setBusy] = useState<string | null>(null);
  const hidden = hiddenKeys(raw);
  // Left out once put away, or once a repeating entry covers it (also one just made, still waiting).
  const shown = repeats.filter((r) => !hidden.includes(r.key) && !covered(r, items));
  if (shown.length === 0) return null;

  const yearly = shown.reduce((a, r) => a + r.amount * 12, 0);
  const title = (r: Repeat) => r.note || nameIn(r.category, lang);

  const hide = (r: Repeat) => {
    try {
      // The last 50 are enough: older ones have long stopped coming.
      localStorage.setItem(HIDDEN, JSON.stringify([...hidden, r.key].slice(-50)));
    } catch {
      // Put away for this view only.
    }
    listeners.forEach((fn) => fn());
  };

  const make = async (r: Repeat) => {
    if (busy) return;
    setBusy(r.key);
    try {
      const res = await runOrKeep(
        "saveRecurring",
        [{ kind: "expense", amount: r.amount, category: r.category, sub: r.sub, wallet: r.wallet, note: r.note ?? "", day: r.day, addNow: false, paidThisMonth: r.paidThisMonth }],
        t,
        { label: t(`নতুন নিয়মিত হিসাব · ${title(r)}`, `New repeating · ${title(r)}`), amount: r.amount },
      );
      if (res.ok) haptic("success");
      toast(res.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card-shadow overflow-hidden rounded-3xl border border-violet-200 bg-white" aria-label={t("নিয়মিত মনে হচ্ছে", "Looks like it repeats")}>
      <div className="flex items-start gap-3 bg-violet-50 px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600" aria-hidden="true">
          <Sparkles className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-violet-900">{t("প্রতি মাসে আসছে মনে হচ্ছে", "These seem to come every month")}</h3>
          <p className="text-[11px] text-violet-800">
            {t(`সব মিলিয়ে বছরে প্রায় ${money(yearly)}। নিয়মিত করলে নিজের দিনে নিজে থেকে লেখা হবে।`, `About ${money(yearly)} a year in all. Made repeating, they are written on their day by themselves.`)}
          </p>
        </div>
      </div>
      <ul className="divide-y divide-slate-100">
        {shown.map((r) => (
          <li key={r.key} className="flex items-center gap-3 px-4 py-3">
            <CatIcon name={r.category} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{title(r)}</p>
              <p className="truncate text-[11px] text-slate-600">
                {t(
                  `মাসের ${bn(r.day, lang)} তারিখের দিকে · গত ${bn(r.months, lang)} মাসে · ${walletLabel(walletMeta(r.wallet), lang)}`,
                  `Around day ${r.day} · seen ${r.months} months · ${walletLabel(walletMeta(r.wallet), lang)}`,
                )}
              </p>
              <p className="font-num text-xs font-bold text-slate-900">{money(r.amount)}</p>
            </div>
            <button
              type="button"
              onClick={() => make(r)}
              disabled={busy !== null}
              className="min-h-10 shrink-0 rounded-full bg-emerald-600 px-3.5 text-xs font-bold text-white transition active:scale-[0.98] disabled:opacity-60"
            >
              {t("নিয়মিত করুন", "Make repeating")}
            </button>
            <button
              type="button"
              onClick={() => hide(r)}
              aria-label={t(`${title(r)}: নিয়মিত নয়, সরিয়ে দিন`, `${title(r)}: not repeating, dismiss`)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
