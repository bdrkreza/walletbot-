"use client";

import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Info, Plane, Plus, Repeat } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import ContactButton from "@/components/ContactButton";
import { useLang, useT } from "@/components/LangProvider";
import { IncomeGate } from "@/components/PrivateIncome";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import { focusOnOpen } from "@/lib/focus";
import { bn, money, monthLabel, shortDate } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { runOrKeep } from "@/lib/offline-run";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { CURRENCIES, currencyOf, INCENTIVE, inTaka, lastRates, remitSummary, type Remittance } from "@/lib/remittance";
import { applyRemittances } from "@/lib/waiting-apply";
import { WALLETS, walletLabel, walletMeta, type WalletId } from "@/lib/wallets";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";
const CONVERT_KEY = "walletbot:fx-rates";

/** "$500", "SAR 1,000": in the currency, with Bangla digits in Bangla. */
function fxText(code: string, n: number, lang: Lang) {
  const c = currencyOf(code);
  const num = bn(Math.round(n * 100) / 100, lang);
  return c.symbol === c.code ? `${c.code} ${num}` : `${c.symbol}${num}`;
}
const currencyName = (code: string, lang: Lang) => (lang === "en" ? currencyOf(code).en : currencyOf(code).bn);
/** A rate as it is quoted: "৳১২২.৫০". */
const rateText = (rate: number, lang: Lang) => `৳${bn(Math.round(rate * 100) / 100, lang)}`;

/**
 * Remittances and foreign money: each remittance received with its currency, the rate and the
 * incentive, written as income in taka; this year's in all, by currency and by sender; and a
 * converter for anything priced in a foreign currency.
 */
function RemittanceView({ list, today, missing }: { list: Remittance[]; today: string; missing: boolean }) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<Remittance | "new" | null>(null);
  const year = today.slice(0, 4);
  const sum = remitSummary(list, `${year}-01-01`, `${year}-12-31`);
  const rates = lastRates(list);

  function remove(r: Remittance) {
    confirm({
      title: t("রেমিট্যান্সটি মুছবেন?", "Delete this remittance?"),
      message: t("এর জন্য লেখা আয়ের হিসাবটিও মুছে যাবে।", "The income entry written for it goes too."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () =>
        toast((await runOrKeep("deleteRemittance", [r.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`রেমিট্যান্স মুছবে · ${fxText(r.currency, r.fx, lang)}`, `To delete · ${fxText(r.currency, r.fx, "en")}`) })).message),
    });
  }

  // The list by month, newest first.
  const months: { month: string; items: Remittance[] }[] = [];
  for (const r of list) {
    const m = r.date.slice(0, 7);
    const last = months[months.length - 1];
    if (last?.month === m) last.items.push(r);
    else months.push({ month: m, items: [r] });
  }

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("রেমিট্যান্স", "Remittance")}</h2>
          <p className="text-xs text-slate-500">{t("প্রবাস থেকে টাকা আর বিদেশি মুদ্রা", "Money from abroad and foreign currency")}</p>
        </div>
        <button type="button" onClick={() => setEditing("new")} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("টাকা এসেছে", "Received")}
        </button>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      <IncomeGate>
        {sum.count > 0 && (
          <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-sky-600 via-sky-700 to-indigo-800 p-5 text-white shadow-lg shadow-sky-700/20">
            <p className="text-xs font-medium text-sky-100">{t(`${bn(Number(year), lang).replace(/[,،]/g, "")} সালে এসেছে`, `Received in ${year}`)}</p>
            <p className="font-num mt-1 text-3xl font-extrabold tracking-tight">{money(sum.total)}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-sky-100">{t("কতবার", "Times")}</p>
                <p className="text-sm font-bold">{bn(sum.count, lang)}</p>
              </div>
              <div>
                <p className="text-sky-100">{t("এর মধ্যে প্রণোদনা", "Of it, incentive")}</p>
                <p className="font-num text-sm font-bold">{money(sum.incentive)}</p>
              </div>
            </div>
            {sum.currencies.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {sum.currencies.map((c) => (
                  <span key={c.code} className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                    {fxText(c.code, c.fx, lang)} · {t("গড়", "avg")} {rateText(c.rate, lang)}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {sum.senders.length > 1 && (
          <section className={`${CARD} divide-y divide-slate-100`}>
            <h3 className="px-4 pb-2 pt-3.5 text-sm font-bold text-slate-900">{t("কে কত পাঠালেন (এ বছর)", "Who sent what (this year)")}</h3>
            {sum.senders.map((s) => (
              <p key={s.name || "-"} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 truncate text-slate-700">
                  {s.name || t("নাম নেই", "No name")} <span className="text-[11px] text-slate-400">· {t(`${bn(s.count, lang)} বার`, `${s.count}×`)}</span>
                </span>
                <span className="font-num shrink-0 font-bold text-slate-900">{money(s.total)}</span>
              </p>
            ))}
          </section>
        )}

        {list.length === 0 && !missing ? (
          <div className={`${CARD} p-6 text-center`}>
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
              <Plane className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-slate-900">{t("কোনো রেমিট্যান্স লেখা নেই", "No remittances yet")}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {t(
                "প্রবাস থেকে টাকা এলে লিখুন: কোন মুদ্রায় কত, কোন রেটে, প্রণোদনাসহ। টাকায় মোট অঙ্কটা আয় হিসেবে নিজে থেকে লেখা হবে।",
                "Write down money sent from abroad: how much in which currency, at what rate, with the incentive. The total in taka is written as income for you.",
              )}
            </p>
          </div>
        ) : (
          months.map((m) => (
            <section key={m.month}>
              <h3 className="px-1 pb-2 text-xs font-bold text-slate-500">{monthLabel(m.month, lang)}</h3>
              <div className={`${CARD} divide-y divide-slate-100`}>
                {m.items.map((r) => {
                  const v = inTaka(r.fx, r.rate, r.incentive);
                  return (
                    <SwipeRow key={r.id} onEdit={() => setEditing(r)} onDelete={() => remove(r)}>
                      <button type="button" onClick={() => setEditing(r)} className="flex w-full items-center gap-3 bg-white px-4 py-3 text-left">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-xs font-extrabold text-sky-700" aria-hidden="true">
                          {r.currency}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-slate-900">{r.sender || currencyName(r.currency, lang)}</span>
                          <span className="block truncate text-[11px] text-slate-500">
                            {fxText(r.currency, r.fx, lang)} × {rateText(r.rate, lang)} · {walletLabel(walletMeta(r.wallet), lang)} · {shortDate(r.date, lang)}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="font-num block text-sm font-extrabold text-emerald-700">+{money(v.total)}</span>
                          {v.incentive > 0 && <span className="font-num block text-[10px] text-slate-500">{t(`প্রণোদনা ${money(v.incentive)}`, `incl. ${money(v.incentive)}`)}</span>}
                        </span>
                      </button>
                    </SwipeRow>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </IncomeGate>

      <Converter rates={rates} today={today} />

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "ব্যাংক বা এক্সচেঞ্জ হাউস যে রেট দিয়েছে সেটাই লিখুন। বৈধ পথে আসা রেমিট্যান্সে সরকার ২.৫% প্রণোদনা দেয়; রেমিট্যান্স আয়করমুক্ত, তাই আয়করের হিসাবে শুরুতে ধরা হয় না।",
          "Use the rate the bank or exchange house gave. Remittances through legal channels earn a 2.5% government incentive; they are free of income tax, so the tax estimate leaves them out at first.",
        )}
      </p>

      {editing && (
        <RemitSheet
          key={editing === "new" ? "new" : editing.id}
          remit={editing === "new" ? null : editing}
          rates={rates}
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

const noChange = () => () => {};
function readRaw() {
  try {
    return localStorage.getItem(CONVERT_KEY);
  } catch {
    return null;
  }
}
function readRates(raw: string | null = readRaw()): Record<string, number> {
  try {
    const v = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(v).filter(([, n]) => typeof n === "number" && n > 0)) as Record<string, number>;
  } catch {
    return {};
  }
}

/** Something priced in a foreign currency, in taka; and written down as an expense or income. */
function Converter({ rates, today }: { rates: Record<string, number>; today: string }) {
  const t = useT();
  const lang = useLang();
  const { copyEntry } = useAppUI();
  const [code, setCode] = useState(Object.keys(rates)[0] ?? "USD");
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState("");
  const typed = parseAmountInput(amount);
  // The rate typed, else the one used last time for it on this phone, else the last received at.
  const kept = readRates(useSyncExternalStore(noChange, readRaw, () => null));
  const known = kept[code] ?? rates[code];
  const shownRate = rate || (known ? String(known) : "");
  const r = parseAmountInput(shownRate);
  const taka = typed !== null && r !== null && typed > 0 && r > 0 ? Math.round(typed * r * 100) / 100 : null;
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";

  function write(kind: "expense" | "income") {
    if (taka === null || r === null || typed === null) return;
    try {
      localStorage.setItem(CONVERT_KEY, JSON.stringify({ ...readRates(), [code]: r }));
    } catch {
      // Remembered for this view only.
    }
    copyEntry({
      id: "",
      kind,
      amount: taka,
      category: kind === "expense" ? "অন্যান্য" : "অন্যান্য আয়",
      sub: null,
      wallet: "cash",
      date: today,
      note: `${fxText(code, typed, "en")} × ৳${r}`,
    });
  }

  return (
    <section className={`${CARD} space-y-2.5 p-4`}>
      <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
        <Repeat className="h-4 w-4 text-sky-600" aria-hidden="true" />
        {t("মুদ্রা থেকে টাকা", "Currency to taka")}
      </h3>
      <div className="grid grid-cols-3 gap-2">
        <div className={box}>
          <label htmlFor="fxCode" className="text-xs text-muted">
            {t("মুদ্রা", "Currency")}
          </label>
          <select
            id="fxCode"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setRate("");
            }}
            className={`${input} appearance-none`}
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </div>
        <div className={box}>
          <label htmlFor="fxAmount" className="text-xs text-muted">
            {t("পরিমাণ", "Amount")}
          </label>
          <input id="fxAmount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={input} />
        </div>
        <div className={box}>
          <label htmlFor="fxRate" className="text-xs text-muted">
            {t("রেট (৳)", "Rate (৳)")}
          </label>
          <input id="fxRate" inputMode="decimal" value={shownRate} onChange={(e) => setRate(e.target.value)} placeholder="0" className={input} />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        {currencyName(code, lang)}
        {taka !== null && (
          <>
            {" = "}
            <span className="font-num text-base font-extrabold text-slate-900">{money(taka)}</span>
          </>
        )}
      </p>
      {taka !== null && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => write("expense")} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-rose-50 text-xs font-bold text-rose-600">
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            {t("খরচ লিখুন", "Add as expense")}
          </button>
          <button type="button" onClick={() => write("income")} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-emerald-50 text-xs font-bold text-emerald-700">
            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
            {t("আয় লিখুন", "Add as income")}
          </button>
        </div>
      )}
    </section>
  );
}

function RemitSheet({ remit, rates, today, onClose, onSaved }: { remit: Remittance | null; rates: Record<string, number>; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const first = Object.keys(rates)[0] ?? "USD";
  const [sender, setSender] = useState(remit?.sender ?? "");
  const [code, setCode] = useState(remit?.currency ?? first);
  const [fx, setFx] = useState(remit ? String(remit.fx) : "");
  const [rate, setRate] = useState(remit ? String(remit.rate) : rates[first] ? String(rates[first]) : "");
  const [withIncentive, setWithIncentive] = useState(remit ? remit.incentive > 0 : true);
  const incentive = withIncentive ? (remit && remit.incentive > 0 ? remit.incentive : INCENTIVE) : 0;
  const [wallet, setWallet] = useState<WalletId>((remit?.wallet as WalletId) ?? "bank");
  const [date, setDate] = useState(remit?.date ?? today);
  const [error, setError] = useState("");
  const [pending, startSave] = useTransition();
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";
  const fxValue = parseAmountInput(fx);
  const rateValue = parseAmountInput(rate);
  const preview = fxValue && rateValue && fxValue > 0 && rateValue > 0 ? inTaka(fxValue, rateValue, incentive) : null;

  return (
    <Sheet title={remit ? t("রেমিট্যান্স এডিট", "Edit remittance") : t("টাকা এসেছে", "Money received")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (!(fxValue && fxValue > 0)) return setError(t("কত এসেছে, লিখুন।", "Enter the amount received."));
          if (!(rateValue && rateValue > 0)) return setError(t("কোন রেটে পেলেন, লিখুন।", "Enter the rate you got."));
          setError("");
          const input = { id: remit?.id, sender: sender.trim(), currency: code, fx: fxValue, rate: rateValue, incentive, date, wallet, tx: remit ? undefined : crypto.randomUUID() };
          startSave(async () => {
            const res = await runOrKeep("saveRemittance", [input], t, {
              done: remit ? t("আপডেট হয়েছে", "Updated") : t("রেমিট্যান্স যোগ হলো", "Remittance added"),
              label: t(`রেমিট্যান্স · ${fxText(code, fxValue, lang)}`, `Remittance · ${fxText(code, fxValue, "en")}`),
              amount: preview?.total,
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div className={`${box} relative pr-12`}>
          <label htmlFor="rmSender" className="text-xs text-muted">
            {t("কে পাঠালেন (না দিলেও চলবে)", "Sent by (optional)")}
          </label>
          <input {...focusOnOpen(!remit)} id="rmSender" value={sender} onChange={(e) => setSender(e.target.value)} maxLength={60} placeholder={t("যেমন: ভাইয়া", "e.g. Brother")} className={input} />
          <ContactButton onPick={(names) => setSender(names[0])} className="absolute right-2 top-1/2 -translate-y-1/2" />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className={box}>
            <label htmlFor="rmCode" className="text-xs text-muted">
              {t("মুদ্রা", "Currency")}
            </label>
            <select
              id="rmCode"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (rates[e.target.value]) setRate(String(rates[e.target.value]));
              }}
              className={`${input} appearance-none`}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {lang === "en" ? c.en : c.bn}
                </option>
              ))}
            </select>
          </div>
          <div className={box}>
            <label htmlFor="rmFx" className="text-xs text-muted">
              {t(`কত এসেছে (${code})`, `Amount (${code})`)}
            </label>
            <input id="rmFx" inputMode="decimal" value={fx} onChange={(e) => setFx(e.target.value)} placeholder="0" className={input} />
          </div>
          <div className={box}>
            <label htmlFor="rmRate" className="text-xs text-muted">
              {t(`রেট (১ ${code} = ৳)`, `Rate (1 ${code} = ৳)`)}
            </label>
            <input id="rmRate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="0" className={input} />
          </div>
          <label htmlFor="rmDate" className={`${box} relative`}>
            <span className="text-xs text-muted">{t("তারিখ", "Date")}</span>
            <span className="truncate font-semibold">{shortDate(date, lang)}</span>
            <input id="rmDate" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
        </div>
        <label className="flex min-h-11 items-center gap-2 px-1 text-sm text-slate-700">
          <input type="checkbox" checked={withIncentive} onChange={(e) => setWithIncentive(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
          {t(`সরকারি প্রণোদনা পেয়েছি (${bn(Math.round(incentive * 1000) / 10 || 2.5, lang)}%)`, `Got the government incentive (${Math.round(incentive * 1000) / 10 || 2.5}%)`)}
        </label>
        <div>
          <p className="mb-1 px-1 text-xs text-muted">{t("কোথায় এলো", "Received in")}</p>
          <div role="radiogroup" aria-label={t("কোথায় এলো", "Received in")} className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
            {WALLETS.map((w) => (
              <button
                key={w.id}
                type="button"
                role="radio"
                aria-checked={wallet === w.id}
                tabIndex={wallet === w.id ? 0 : -1}
                onClick={() => setWallet(w.id)}
                className={`min-h-11 truncate rounded-xl px-1 text-xs ${wallet === w.id ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
              >
                {walletLabel(w, lang)}
              </button>
            ))}
          </div>
        </div>
        {preview && (
          <p className="rounded-2xl bg-sky-50 p-3 text-xs leading-relaxed text-sky-900">
            {incentive > 0
              ? t(
                  `${money(preview.taka)} + প্রণোদনা ${money(preview.incentive)} = মোট ${money(preview.total)}, "রেমিট্যান্স" খাতে আয় হিসেবে লেখা হবে।`,
                  `${money(preview.taka)} + ${money(preview.incentive)} incentive = ${money(preview.total)}, written as income under Remittance.`,
                )
              : t(`মোট ${money(preview.total)}, "রেমিট্যান্স" খাতে আয় হিসেবে লেখা হবে।`, `${money(preview.total)} in all, written as income under Remittance.`)}
          </p>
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
export default function RemittanceClient(props: import("react").ComponentProps<typeof RemittanceView>) {
  useRememberScreen("remittance", props);
  return <RemittanceShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function RemittanceRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="remittance" fallback={children} view={(props: import("react").ComponentProps<typeof RemittanceView>) => <RemittanceShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function RemittanceShown(props: import("react").ComponentProps<typeof RemittanceView>) {
  return <RemittanceView {...useWaitingItems(props, applyRemittances)} />;
}

