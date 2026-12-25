"use client";

import LineInput from "@/components/LineInput";
import { Check, Minus, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { parseAmountInput } from "@/lib/budget";
import { cashGap, countTotal, fixEntry, MAX_COUNT, NOTES, type Counts } from "@/lib/cash-count";
import { bn, money, todayDhaka } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import { runOrKeep } from "@/lib/offline-run";
import { useAppUI } from "./AppUI";
import { useLang, useT } from "./LangProvider";
import { Sheet } from "./Sheet";

/**
 * "Count the cash in hand": the notes one by one, against what the app says the cash wallet
 * holds (`app`, undefined when cash isn't tracked). A gap is written as an entry, or the counted
 * sum becomes the wallet's balance.
 */
export default function CashCountSheet({ app, low, onClose }: { app: number | undefined; low: number | undefined; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { toast, copyEntry } = useAppUI();
  const [counts, setCounts] = useState<Counts>({});
  const [loose, setLoose] = useState("");
  const [pending, start] = useTransition();
  const counted = countTotal(counts, parseAmountInput(loose) ?? 0);
  const touched = counted > 0 || Object.values(counts).some((n) => (n ?? 0) > 0);
  const gap = app === undefined ? null : cashGap(counted, app);
  const fix = gap ? fixEntry(gap) : null;

  const set = (note: number, n: number) => setCounts((c) => ({ ...c, [note]: Math.max(0, Math.min(MAX_COUNT, Math.trunc(n) || 0)) }));

  function setBalance() {
    start(async () => {
      const res = await runOrKeep("setWalletBalances", [[{ wallet: "cash", amount: counted, low: low ?? null, changed: true }]], t, {
        label: t("নগদের ব্যালেন্স", "Cash balance"),
        done: t("নগদের ব্যালেন্স ঠিক করা হলো", "Cash balance set"),
      });
      if (res.ok) haptic("success");
      onClose();
      toast(res.message);
    });
  }

  function writeEntry() {
    if (!fix) return;
    onClose();
    copyEntry({
      id: "",
      kind: fix.kind,
      amount: fix.amount,
      category: fix.category,
      sub: null,
      wallet: "cash",
      date: todayDhaka(),
      note: t("নগদ গুনে মেলানো", "Cash count"),
    });
  }

  return (
    <Sheet title={t("নগদ গুনে মেলান", "Count your cash")} onClose={onClose}>
      <div className="space-y-3 px-5 pb-5 pt-3">
        <p className="text-xs leading-relaxed text-slate-500">
          {app === undefined
            ? t("হাতে কোন নোট কয়টা আছে গুনে লিখুন। মোটটা নগদের ব্যালেন্স হিসেবে রাখা যাবে।", "Count each note you have. The total can become your cash balance.")
            : t(`অ্যাপের হিসাবে নগদ আছে ${money(app)}। হাতে কোন নোট কয়টা, গুনে লিখুন।`, `The app says you have ${money(app)} in cash. Count each note you hold.`)}
        </p>

        <div className="overflow-hidden rounded-2xl ring-1 ring-slate-100">
          <div className="divide-y divide-slate-100">
            {NOTES.map((note) => {
              const n = counts[note] ?? 0;
              const name = t(`${bn(note, lang)} টাকার নোট`, `${note} taka notes`);
              return (
                <div key={note} className="flex items-center gap-2 px-3 py-1.5">
                  <span className="font-num w-14 shrink-0 text-sm font-extrabold text-slate-900">৳{bn(note, lang)}</span>
                  <span className="text-xs text-slate-400" aria-hidden="true">
                    ×
                  </span>
                  <span className="flex items-center gap-1">
                    <button type="button" onClick={() => set(note, n - 1)} disabled={n === 0} aria-label={t(`${name} একটা কম`, `One fewer ${note}`)} className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 disabled:opacity-40">
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <LineInput
                      inputMode="numeric"
                      aria-label={t(`${name} কয়টা`, `How many ${note}s`)}
                      value={n ? String(n) : ""}
                      onChange={(e) => set(note, parseAmountInput(e.target.value) ?? 0)}
                      placeholder="0"
                      className="font-num h-9 w-14 rounded-xl bg-slate-50 text-center text-sm font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                    <button type="button" onClick={() => set(note, n + 1)} aria-label={t(`${name} একটা বেশি`, `One more ${note}`)} className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </span>
                  <span className="font-num min-w-0 flex-1 truncate text-right text-xs font-semibold text-slate-600">{n ? money(note * n) : ""}</span>
                </div>
              );
            })}
            <div className="flex items-center gap-2 px-3 py-2">
              <label htmlFor="ccLoose" className="min-w-0 flex-1 text-sm font-semibold text-slate-700">
                {t("খুচরো ও কয়েন", "Coins and loose change")}
              </label>
              <LineInput id="ccLoose" inputMode="decimal" value={loose} onChange={(e) => setLoose(e.target.value)} placeholder="0" className="font-num h-9 w-24 rounded-xl bg-slate-50 px-2.5 text-right text-sm font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500/30" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 p-3.5" aria-live="polite">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">{t("গুনে পেলেন", "Counted")}</span>
            <span className="font-num text-xl font-extrabold text-slate-900">{money(counted)}</span>
          </div>
          {touched && gap && (
            <p className={`mt-1 text-xs font-bold ${gap.state === "match" ? "text-emerald-700" : gap.state === "short" ? "text-rose-600" : "text-sky-700"}`}>
              {gap.state === "match"
                ? t("মিলে গেছে! হিসাব ঠিক আছে", "It matches: your books are right")
                : gap.state === "short"
                  ? t(`${money(gap.gap)} কম: কোনো খরচ লেখা হয়নি হয়তো`, `${money(gap.gap)} short: maybe something spent wasn't written`)
                  : t(`${money(gap.gap)} বেশি: কোনো আয় লেখা হয়নি হয়তো`, `${money(gap.gap)} over: maybe money in wasn't written`)}
            </p>
          )}
        </div>

        {touched &&
          (app === undefined ? (
            <button type="button" onClick={setBalance} disabled={pending} className="min-h-12 w-full rounded-full bg-brand text-sm font-bold text-white disabled:opacity-60">
              {t("এটাই নগদের ব্যালেন্স হিসেবে রাখুন", "Keep this as the cash balance")}
            </button>
          ) : gap?.state === "match" ? (
            <button type="button" onClick={onClose} className="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-full bg-brand text-sm font-bold text-white">
              <Check className="h-4 w-4" aria-hidden="true" />
              {t("ঠিক আছে", "Done")}
            </button>
          ) : (
            <div className="space-y-2">
              <button type="button" onClick={writeEntry} className="min-h-12 w-full rounded-full bg-brand text-sm font-bold text-white">
                {fix?.kind === "expense" ? t(`${money(gap!.gap)} খরচ হিসেবে লিখুন`, `Write ${money(gap!.gap)} as spent`) : t(`${money(gap!.gap)} আয় হিসেবে লিখুন`, `Write ${money(gap!.gap)} as money in`)}
              </button>
              <button type="button" onClick={setBalance} disabled={pending} className="min-h-12 w-full rounded-full bg-slate-100 text-sm font-bold text-slate-800 disabled:opacity-60">
                {t(`শুধু ব্যালেন্স ${money(counted)} করে দিন`, `Just set the balance to ${money(counted)}`)}
              </button>
              <p className="px-1 text-[11px] leading-relaxed text-slate-500">
                {t(
                  "খরচ বা আয় লিখলে মাসের হিসাবেও আসে। শুধু ব্যালেন্স বদলালে মাসের হিসাব যেমন ছিল তেমনই থাকে।",
                  "Writing an entry counts it in the month too. Setting the balance alone leaves the month as it was.",
                )}
              </p>
            </div>
          ))}
      </div>
    </Sheet>
  );
}
