"use client";

import { ArrowLeft, Building2, ChevronDown, Info, Landmark, PiggyBank, Plus, ScrollText, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import { DEPOSIT_KINDS, depositState, depositsTotal, PAYOUTS, type Deposit, type DepositEvent, type DepositKind, type Payout } from "@/lib/deposits";
import { focusOnOpen } from "@/lib/focus";
import { bn, money, shortDate } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import { runOrKeep } from "@/lib/offline-run";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { applyDeposits } from "@/lib/waiting-apply";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

const KINDS = (t: T): Record<DepositKind, { label: string; icon: LucideIcon; tile: string }> => ({
  dps: { label: "DPS", icon: PiggyBank, tile: "bg-pink-50 text-pink-600" },
  fdr: { label: "FDR", icon: Building2, tile: "bg-sky-50 text-sky-700" },
  sanchay: { label: t("সঞ্চয়পত্র", "Sanchayapatra"), icon: ScrollText, tile: "bg-emerald-50 text-emerald-700" },
});

/** The date with its year: "১০ জানু ২০২৭". */
const fullDate = (date: string, lang: Lang) => `${shortDate(date, lang)} ${bn(Number(date.slice(0, 4)), lang).replace(/[,،]/g, "")}`;

/** "পরের কিস্তি ১০ জানু ২০২৭ · ৳ 1,000", and the like. */
function nextLine(e: DepositEvent | null, t: T, lang: Lang): string {
  if (!e) return t("মেয়াদ শেষ: টাকা তুলে নিলে হিসাবটি বন্ধ করুন", "Term over: close it once the money is taken out");
  const when = fullDate(e.date, lang);
  if (e.kind === "installment") return t(`পরের কিস্তি ${when} · ${money(e.amount)}`, `Next installment ${when} · ${money(e.amount)}`);
  if (e.kind === "profit") return t(`পরের মুনাফা ${when} · ${money(e.amount)}`, `Next profit ${when} · ${money(e.amount)}`);
  return t(`মেয়াদ শেষ ${when} · পাবেন ${money(e.amount)}`, `Ends ${when} · you get ${money(e.amount)}`);
}

/**
 * Savings schemes: each DPS, FDR and sanchayapatra with what is in it, what it is worth now, what
 * comes next and what it comes to at the end. Estimates from what was written down (lib/deposits).
 */
function DepositsView({ deposits, missing, today }: { deposits: Deposit[]; missing: boolean; today: string }) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<Deposit | "new" | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const kinds = KINDS(t);
  const open = deposits.filter((d) => !d.closed);
  const closed = deposits.filter((d) => d.closed);
  const total = depositsTotal(deposits, today);

  function remove(d: Deposit) {
    confirm({
      title: t("হিসাবটি মুছবেন?", "Delete this?"),
      message: t(`"${d.name}" মুছে যাবে। টাকা তুলে নিয়ে থাকলে মুছে না দিয়ে বন্ধ করে রাখতে পারেন।`, `"${d.name}" will be deleted. If the money was taken out, you can close it instead and keep the record.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteDeposit", [d.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`মুছবে · ${d.name}`, `To delete · ${d.name}`) })).message),
    });
  }

  const row = (d: Deposit) => {
    const k = kinds[d.kind];
    const s = depositState(d, today);
    return (
      <SwipeRow key={d.id} onEdit={() => setEditing(d)} onDelete={() => remove(d)}>
        <button type="button" onClick={() => setEditing(d)} className="flex w-full items-center gap-3 bg-white px-4 py-3 text-left">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${k.tile}`} aria-hidden="true">
            <k.icon className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-slate-900">{d.name}</span>
            <span className="block truncate text-[11px] text-slate-500">
              {k.label} · {t(`${bn(d.rate, lang)}% মুনাফা`, `${d.rate}% profit`)} · {t(`${bn(d.months, lang)} মাস`, `${d.months} months`)}
            </span>
            {!d.closed && <span className={`block truncate text-[11px] font-semibold ${s.next ? "text-slate-600" : "text-amber-700"}`}>{nextLine(s.next, t, lang)}</span>}
          </span>
          <span className="shrink-0 text-right">
            <span className="font-num block text-sm font-extrabold text-slate-900">{money(s.now)}</span>
            <span className="block text-[10px] text-slate-500">{d.closed ? t("বন্ধ", "Closed") : t("এখন", "Now")}</span>
          </span>
        </button>
      </SwipeRow>
    );
  };

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("সঞ্চয় হিসাব", "Savings schemes")}</h2>
          <p className="text-xs text-slate-500">{t("DPS, FDR আর সঞ্চয়পত্র", "DPS, FDR and savings certificates")}</p>
        </div>
        <button type="button" onClick={() => setEditing("new")} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("যোগ করুন", "Add")}
        </button>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {open.length > 0 && (
        <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-5 text-white shadow-lg shadow-emerald-700/20">
          <p className="text-xs font-medium text-emerald-100">{t("সব মিলিয়ে এখন আছে", "Worth now, in all")}</p>
          <p className="font-num mt-1 text-3xl font-extrabold tracking-tight">{money(total.now)}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-emerald-100">{t("জমা দিয়েছেন", "Put in")}</p>
              <p className="font-num text-sm font-bold">{money(total.putIn)}</p>
            </div>
            <div>
              <p className="text-emerald-100">{t("মেয়াদে পাবেন", "At the end")}</p>
              <p className="font-num text-sm font-bold">{money(total.atEnd)}</p>
            </div>
          </div>
        </section>
      )}

      {open.length === 0 && !missing ? (
        <div className={`${CARD} p-6 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
            <Landmark className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-900">{t("কোনো সঞ্চয় হিসাব নেই", "No savings schemes yet")}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              "DPS, FDR বা সঞ্চয়পত্র যোগ করুন: কত জমা হলো, এখন কত আছে, পরের কিস্তি বা মুনাফা কবে, আর মেয়াদে কত পাবেন, সব হিসাব হবে।",
              "Add a DPS, an FDR or savings certificates: what is in, what it is worth now, when the next installment or profit is, and what you get at the end.",
            )}
          </p>
        </div>
      ) : (
        open.length > 0 && <div className={`${CARD} divide-y divide-slate-100`}>{open.map(row)}</div>
      )}

      {closed.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowClosed(!showClosed)} aria-expanded={showClosed} className="flex w-full items-center gap-1 px-1 py-2 text-xs font-bold text-slate-500">
            {t(`বন্ধ হিসাব (${bn(closed.length, lang)})`, `Closed (${closed.length})`)}
            <ChevronDown className={`h-3.5 w-3.5 transition ${showClosed ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {showClosed && <div className={`${CARD} divide-y divide-slate-100 opacity-80`}>{closed.map(row)}</div>}
        </section>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "এগুলো আনুমানিক হিসাব: DPS-এ মাসিক চক্রবৃদ্ধি, FDR আর সঞ্চয়পত্রে সরল মুনাফা ধরা হয়েছে, উৎসে কর বাদ দিয়ে। DPS-এর কিস্তি তারিখমতো দেওয়া ধরা হয়। ব্যাংকের হিসাব একটু আলাদা হতে পারে।",
          "These are estimates: monthly compound profit for a DPS, simple profit for an FDR and savings certificates, less the tax at source. A DPS's installments are taken as paid on their days. The bank's figures may differ a little.",
        )}
      </p>

      {editing && (
        <DepositSheet
          key={editing === "new" ? "new" : editing.id}
          deposit={editing === "new" ? null : editing}
          today={today}
          onClose={() => setEditing(null)}
          onSaved={(m) => {
            setEditing(null);
            toast(m);
          }}
        />
      )}
    </div>
  );
}

/** Usual terms, in months, offered as chips for each kind. */
const TERMS: Record<DepositKind, number[]> = { dps: [36, 60, 120], fdr: [3, 6, 12], sanchay: [36, 60] };

function DepositSheet({ deposit, today, onClose, onSaved }: { deposit: Deposit | null; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const kinds = KINDS(t);
  const [kind, setKind] = useState<DepositKind>(deposit?.kind ?? "dps");
  const [name, setName] = useState(deposit?.name ?? "");
  const [amount, setAmount] = useState(deposit ? String(deposit.amount) : "");
  const [rate, setRate] = useState(deposit ? String(deposit.rate) : "");
  const [start, setStart] = useState(deposit?.start ?? today);
  const [months, setMonths] = useState(deposit ? String(deposit.months) : "");
  const [every, setEvery] = useState<Payout>(deposit?.every ?? 3);
  const [tax, setTax] = useState(deposit ? String(deposit.tax) : "10");
  const [closed, setClosed] = useState(deposit?.closed ?? false);
  const [error, setError] = useState("");
  const [pending, startSave] = useTransition();
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";

  const values = {
    amount: parseAmountInput(amount),
    rate: parseAmountInput(rate),
    months: parseAmountInput(months),
    tax: parseAmountInput(tax),
  };
  const ready = values.amount !== null && values.amount > 0 && values.rate !== null && values.rate >= 0 && values.months !== null && values.months >= 1 && values.tax !== null;
  const draft: Deposit | null = ready
    ? { id: "draft", kind, name, amount: values.amount!, rate: values.rate!, start, months: Math.round(values.months!), every: kind === "sanchay" ? every : 0, tax: values.tax!, closed: false }
    : null;
  const preview = draft ? depositState(draft, today) : null;

  const payoutLabel = (p: Payout) => (p === 0 ? t("মেয়াদ শেষে", "At the end") : p === 1 ? t("প্রতি মাসে", "Monthly") : t("৩ মাস পরপর", "Every 3 months"));

  return (
    <Sheet title={deposit ? t("সঞ্চয় হিসাব এডিট", "Edit savings scheme") : t("নতুন সঞ্চয় হিসাব", "New savings scheme")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return setError(t("নাম দিন, যেমন ব্যাংকের নাম।", "Give it a name, such as the bank's."));
          if (!(values.amount && values.amount > 0)) return setError(kind === "dps" ? t("মাসিক কিস্তির অঙ্ক দিন।", "Enter the monthly installment.") : t("জমার টাকার অঙ্ক দিন।", "Enter the sum put in."));
          if (values.rate === null || values.rate < 0 || values.rate > 50) return setError(t("মুনাফার হার দিন (বছরে %)।", "Enter the profit rate (% a year)."));
          if (values.months === null || values.months < 1 || values.months > 360) return setError(t("মেয়াদ কত মাস, দিন।", "Enter the term in months."));
          if (values.tax === null || values.tax < 0 || values.tax > 100) return setError(t("করের হার ঠিক নয়।", "Enter a valid tax rate."));
          setError("");
          const input = {
            id: deposit?.id,
            kind,
            name: name.trim(),
            amount: values.amount,
            rate: values.rate,
            start,
            months: Math.round(values.months),
            every: kind === "sanchay" ? every : 0,
            tax: values.tax,
            closed,
          };
          startSave(async () => {
            const res = await runOrKeep("saveDeposit", [input], t, {
              label: deposit ? t(`সঞ্চয় বদল · ${input.name}`, `Savings change · ${input.name}`) : t(`নতুন সঞ্চয় · ${input.name}`, `New savings · ${input.name}`),
              amount: input.amount,
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div role="radiogroup" aria-label={t("ধরন", "Kind")} className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
          {DEPOSIT_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              tabIndex={kind === k ? 0 : -1}
              onClick={() => setKind(k)}
              className={`min-h-11 truncate rounded-xl px-1 text-sm ${kind === k ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
            >
              {kinds[k].label}
            </button>
          ))}
        </div>

        <div className={box}>
          <label htmlFor="depName" className="text-xs text-muted">
            {t("নাম", "Name")}
          </label>
          <input
            {...focusOnOpen(!deposit)}
            id="depName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder={kind === "sanchay" ? t("যেমন: পরিবার সঞ্চয়পত্র", "e.g. Paribar Sanchayapatra") : t("যেমন: ডাচ্-বাংলা ব্যাংক", "e.g. Dutch-Bangla Bank")}
            className={input}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={box}>
            <label htmlFor="depAmount" className="text-xs text-muted">
              {kind === "dps" ? t("মাসিক কিস্তি (৳)", "Monthly (৳)") : t("জমার টাকা (৳)", "Sum put in (৳)")}
            </label>
            <input id="depAmount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={input} />
          </div>
          <div className={box}>
            <label htmlFor="depRate" className="text-xs text-muted">
              {t("মুনাফা (বছরে %)", "Profit (% a year)")}
            </label>
            <input id="depRate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="0" className={input} />
          </div>
          <label htmlFor="depStart" className={`${box} relative`}>
            <span className="text-xs text-muted">{kind === "dps" ? t("প্রথম কিস্তি", "First installment") : t("শুরুর তারিখ", "Started on")}</span>
            <span className="truncate font-semibold">{fullDate(start, lang)}</span>
            <input
              id="depStart"
              type="date"
              value={start}
              onChange={(e) => e.target.value && setStart(e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
          <div className={box}>
            <label htmlFor="depMonths" className="text-xs text-muted">
              {t("মেয়াদ (মাস)", "Term (months)")}
            </label>
            <input id="depMonths" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} placeholder="0" className={input} />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label={t("সাধারণ মেয়াদ", "Usual terms")}>
          {TERMS[kind].map((m) => (
            <button key={m} type="button" onClick={() => setMonths(String(m))} className={`min-h-9 rounded-full px-3 text-xs font-semibold ${months === String(m) ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"}`}>
              {m % 12 === 0 ? t(`${bn(m / 12, lang)} বছর`, `${m / 12} yr`) : t(`${bn(m, lang)} মাস`, `${m} mo`)}
            </button>
          ))}
        </div>

        {kind === "sanchay" && (
          <div>
            <p className="mb-1 px-1 text-xs text-muted">{t("মুনাফা পান", "Profit paid")}</p>
            <div role="radiogroup" aria-label={t("মুনাফা পান", "Profit paid")} className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
              {PAYOUTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={every === p}
                  tabIndex={every === p ? 0 : -1}
                  onClick={() => setEvery(p)}
                  className={`min-h-11 truncate rounded-xl px-1 text-xs ${every === p ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
                >
                  {payoutLabel(p)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={box}>
          <label htmlFor="depTax" className="text-xs text-muted">
            {t("মুনাফা থেকে উৎসে কর (%)", "Tax at source on profit (%)")}
          </label>
          <input id="depTax" inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} placeholder="10" className={input} />
        </div>

        {preview && (
          <p className="rounded-2xl bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900">
            {kind === "sanchay" && every > 0
              ? t(
                  `মোট মুনাফা ${money(preview.profit)} (কর বাদে), ${every === 1 ? "প্রতি মাসে" : "৩ মাস পরপর"} ভাগে ভাগে। মেয়াদ শেষ ${fullDate(preview.ends, lang)}, তখন জমার ${money(preview.atEnd)} ফেরত।`,
                  `${money(preview.profit)} profit in all (after tax), paid ${every === 1 ? "monthly" : "every 3 months"}. Ends ${fullDate(preview.ends, lang)}, when the ${money(preview.atEnd)} comes back.`,
                )
              : t(
                  `মেয়াদ শেষ ${fullDate(preview.ends, lang)}, পাবেন ${money(preview.atEnd)} (মুনাফা ${money(preview.profit)}, কর বাদে)।`,
                  `Ends ${fullDate(preview.ends, lang)}: you get ${money(preview.atEnd)} (${money(preview.profit)} profit, after tax).`,
                )}
          </p>
        )}

        {deposit && (
          <label className="flex min-h-11 items-center gap-2 px-1 text-sm text-slate-700">
            <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            {t("বন্ধ (টাকা তুলে নিয়েছি)", "Closed (money taken out)")}
          </label>
        )}

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="min-h-12 w-full rounded-full bg-brand font-bold text-white disabled:opacity-60">
          {pending ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function DepositsClient(props: import("react").ComponentProps<typeof DepositsView>) {
  useRememberScreen("deposits", props);
  return <DepositsShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function DepositsRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="deposits" fallback={children} view={(props: import("react").ComponentProps<typeof DepositsView>) => <DepositsShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function DepositsShown(props: import("react").ComponentProps<typeof DepositsView>) {
  return <DepositsView {...useWaitingItems(props, applyDeposits)} />;
}
