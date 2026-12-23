"use client";

import { ArrowLeft, Gauge, Info, Plus, Settings2, Zap } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import { bn, money, monthLabel, shortDate, shortMonth } from "@/lib/format";
import type { T } from "@/lib/i18n";
import { runOrKeep } from "@/lib/offline-run";
import { billFor, LIFELINE, monthUse, SETUP, TARIFF, TARIFF_FROM, unitsFor, type Bill, type PowerSetup, type Reading } from "@/lib/power";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { applyPower } from "@/lib/waiting-apply";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

/** Load, rent and the tariff as set on this phone (the tariff changes now and then). */
const KEY = "walletbot:power";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const readRaw = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback);
function parse(raw: string | null): PowerSetup {
  if (!raw) return SETUP;
  try {
    const v = JSON.parse(raw);
    const steps = Array.isArray(v?.tariff?.steps) && v.tariff.steps.length === TARIFF.steps.length ? v.tariff.steps : TARIFF.steps;
    return {
      load: num(v.load, SETUP.load),
      rent: num(v.rent, SETUP.rent),
      tariff: {
        lifeline: num(v?.tariff?.lifeline, TARIFF.lifeline),
        steps: TARIFF.steps.map((s, i) => ({ upTo: s.upTo, rate: num(steps[i]?.rate, s.rate) })),
        demand: num(v?.tariff?.demand, TARIFF.demand),
        vat: num(v?.tariff?.vat, TARIFF.vat),
      },
    };
  } catch {
    return SETUP;
  }
}
function save(s: PowerSetup | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    // Kept for this view only.
  }
  listeners.forEach((fn) => fn());
}

/** The bill's parts, one line each. */
function BillLines({ bill, t }: { bill: Bill; t: T }) {
  const lines: [string, number][] = [
    [t("ইউনিটের দাম", "Energy"), bill.energy],
    [t("ডিমান্ড চার্জ", "Demand charge"), bill.demand],
    [t("ভ্যাট", "VAT"), bill.vat],
  ];
  if (bill.rent) lines.push([t("মিটার ভাড়া", "Meter rent"), bill.rent]);
  return (
    <dl className="space-y-0.5 text-[11px] text-slate-600">
      {lines.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-2">
          <dt>{k}</dt>
          <dd className="font-num font-semibold">{money(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The electricity bill: this month's estimate from meter readings, a calculator, and the year's bills. */
function PowerView({ readings, spent, today, missing }: { readings: Reading[]; spent: { month: string; amount: number }[]; today: string; missing: boolean }) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const setup = parse(useSyncExternalStore(subscribe, readRaw, () => null));
  const [reading, setReading] = useState("");
  const [on, setOn] = useState(today);
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();
  const [mode, setMode] = useState<"units" | "taka">("units");
  const [calc, setCalc] = useState("");
  const [settings, setSettings] = useState(false);

  const sorted = [...readings].sort((a, b) => b.on.localeCompare(a.on));
  const use = monthUse(readings, today);
  const estimate = use ? billFor(use.projected, setup) : null;
  const month = today.slice(0, 7);
  const lastMonth = spent.filter((s) => s.month < month).at(-1);
  const top = Math.max(1, ...spent.map((s) => s.amount));
  const typed = parseAmountInput(calc);

  function add(e: React.FormEvent) {
    e.preventDefault();
    const n = parseAmountInput(reading);
    if (n === null || !(n >= 0)) return setError(t("মিটারে যা দেখাচ্ছে, সেই সংখ্যাটা লিখুন।", "Enter the number the meter shows."));
    const latest = sorted.find((r) => r.on < on);
    if (latest && n < latest.reading) return setError(t(`আগের রিডিং (${bn(latest.reading, lang)}) থেকে কম। মিটার বদলালে আগের রিডিংগুলো মুছে দিন।`, `Lower than the last reading (${latest.reading}). For a new meter, delete the old readings.`));
    setError("");
    startSave(async () => {
      const res = await runOrKeep("saveReading", [{ on, reading: n }], t, { done: t("রিডিং রাখা হলো", "Reading kept"), label: t(`মিটার রিডিং · ${bn(n, lang)}`, `Meter reading · ${n}`) });
      if (res.ok) {
        setReading("");
        setOn(today);
      }
      toast(res.message);
    });
  }

  function remove(r: Reading) {
    confirm({
      title: t("রিডিং মুছবেন?", "Delete this reading?"),
      message: t(`${shortDate(r.on, lang)}-এর রিডিং ${bn(r.reading, lang)}`, `${shortDate(r.on, lang)}: ${r.reading}`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteReading", [r.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t("রিডিং মুছবে", "Delete reading") })).message),
    });
  }

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("বিদ্যুৎ বিল", "Electricity bill")}</h2>
          <p className="text-xs text-slate-500">{t("মিটারের রিডিং থেকে মাসের আন্দাজ", "The month's bill from meter readings")}</p>
        </div>
        <button type="button" onClick={() => setSettings(true)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700">
          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t("দর ও লোড", "Rates")}
        </button>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      <section className="rounded-3xl border border-amber-200 bg-amber-50 p-4" aria-labelledby="pwMonth">
        <h3 id="pwMonth" className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
          <Zap className="h-4 w-4" aria-hidden="true" />
          {t(`${monthLabel(month, lang)}: মাস শেষের আন্দাজ`, `${monthLabel(month, lang)}: by the month's end`)}
        </h3>
        {use && estimate ? (
          <>
            <p className="font-num mt-1 text-2xl font-extrabold text-slate-900">{money(Math.round(estimate.total))}</p>
            <p className="text-xs text-slate-700">
              {t(
                `প্রায় ${bn(use.projected, lang)} ইউনিট · দিনে ${bn(use.perDay, lang)} ইউনিট · এ পর্যন্ত ${bn(use.used, lang)} ইউনিট`,
                `About ${use.projected} units · ${use.perDay} a day · ${use.used} so far`,
              )}
            </p>
            {use.projected > LIFELINE && use.projected <= LIFELINE + 15 && (
              <p className="mt-1 text-[11px] font-semibold text-amber-800">
                {t(`${bn(LIFELINE, lang)} ইউনিটের মধ্যে থাকলে সব ইউনিট কম দামে (লাইফলাইন)`, `Keep to ${LIFELINE} units and every unit is at the lifeline rate`)}
              </p>
            )}
            {lastMonth && (
              <p className="mt-1 text-[11px] text-slate-600">
                {t(`গত মাসে খরচ লেখা হয়েছিল ${money(lastMonth.amount)}`, `Last month's written bill: ${money(lastMonth.amount)}`)}
              </p>
            )}
            <div className="mt-2 border-t border-amber-200 pt-2">
              <BillLines bill={estimate} t={t} />
            </div>
          </>
        ) : (
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            {t(
              "মিটারে যে সংখ্যা দেখায় (kWh), মাঝে মাঝে লিখে রাখুন। দুটো রিডিং হলেই দিনে কত ইউনিট যাচ্ছে আর মাস শেষে বিল কত হবে, তার আন্দাজ দেখাবে।",
              "Write down the number your meter shows (kWh) now and then. With two readings you'll see the units a day and the month's likely bill.",
            )}
          </p>
        )}
      </section>

      <form autoComplete="off" onSubmit={add} className={`${CARD} space-y-2 p-4`}>
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Gauge className="h-4 w-4 text-slate-500" aria-hidden="true" />
          {t("মিটার রিডিং লিখুন", "Write a meter reading")}
        </h3>
        <div className="flex gap-2">
          <label htmlFor="pwReading" className="sr-only">
            {t("মিটারের রিডিং", "Meter reading")}
          </label>
          <input id="pwReading" inputMode="decimal" value={reading} onChange={(e) => setReading(e.target.value)} placeholder={t("যেমন: ১২৩৪৫", "e.g. 12345")} className="font-num h-12 min-w-0 flex-1 rounded-2xl border border-line bg-card px-4 text-sm font-semibold outline-none focus:border-brand" />
          <label htmlFor="pwOn" className="relative flex h-12 shrink-0 items-center rounded-2xl border border-line bg-card px-3 text-xs font-semibold text-slate-700">
            {on === today ? t("আজ", "Today") : shortDate(on, lang)}
            <input id="pwOn" type="date" value={on} max={today} onChange={(e) => e.target.value && setOn(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} aria-label={t("রিডিংয়ের তারিখ", "Reading date")} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
          <button type="submit" disabled={saving || missing} aria-label={t("রিডিং রাখুন", "Keep reading")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white disabled:opacity-60">
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
      </form>

      <section className={`${CARD} space-y-3 p-4`} aria-labelledby="pwCalc">
        <h3 id="pwCalc" className="text-sm font-bold text-slate-900">
          {t("হিসাব করে দেখুন", "Work it out")}
        </h3>
        <div role="radiogroup" aria-label={t("কী থেকে হিসাব", "Work out from")} className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
          {(
            [
              ["units", t("ইউনিটে কত টাকা", "Units → taka")],
              ["taka", t("টাকায় কত ইউনিট", "Taka → units")],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} tabIndex={mode === k ? 0 : -1} onClick={() => setMode(k)} className={`min-h-11 rounded-xl text-xs ${mode === k ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}>
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <span className="shrink-0">{mode === "units" ? t("মাসে ইউনিট", "Units a month") : t("রিচার্জ (টাকা)", "Recharge (taka)")}</span>
          <input inputMode="decimal" value={calc} onChange={(e) => setCalc(e.target.value)} placeholder="0" className="font-num min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-right text-sm font-bold text-slate-900 outline-none focus:border-emerald-500" />
        </label>
        {typed !== null && typed > 0 && (
          <div className="rounded-2xl bg-slate-50 p-3" aria-live="polite">
            {mode === "units" ? (
              <>
                <p className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">{t("মাসের বিল", "Month's bill")}</span>
                  <span className="font-num text-lg font-extrabold text-slate-900">{money(billFor(typed, setup).total)}</span>
                </p>
                <BillLines bill={billFor(typed, setup)} t={t} />
              </>
            ) : (
              <>
                <p className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">{t("মাসে প্রায়", "About")}</span>
                  <span className="font-num text-lg font-extrabold text-slate-900">{t(`${bn(unitsFor(typed, setup), lang)} ইউনিট`, `${unitsFor(typed, setup)} units`)}</span>
                </p>
                <p className="text-[11px] text-slate-500">{t("মাসের ডিমান্ড চার্জ, ভ্যাট আর ভাড়া বাদ দিয়ে; মাসের প্রথম রিচার্জ থেকে কাটে", "After the month's demand charge, VAT and rent, which come off the month's first recharge")}</p>
              </>
            )}
          </div>
        )}
      </section>

      {spent.some((s) => s.amount > 0) && (
        <section className={`${CARD} p-4`} aria-labelledby="pwSpent">
          <h3 id="pwSpent" className="text-sm font-bold text-slate-900">
            {t("বিদ্যুতে খরচ (লেখা হিসাব)", "Spent on electricity (written)")}
          </h3>
          <div className="mt-3 flex h-28 items-end gap-1" role="list">
            {spent.map((s) => (
              <div key={s.month} role="listitem" className="flex min-w-0 flex-1 flex-col items-center gap-1" aria-label={`${monthLabel(s.month, lang)}: ${money(s.amount)}`}>
                <span className={`w-full rounded-t-md ${s.month === month ? "bg-amber-500" : "bg-amber-300"}`} style={{ height: `${Math.max(2, Math.round((s.amount / top) * 88))}px` }} aria-hidden="true" />
                <span className="text-[9px] text-slate-500" aria-hidden="true">
                  {shortMonth(s.month, lang)}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">{t("বিল খাতের \"বিদ্যুৎ\" ধরনে লেখা খরচ থেকে", "From expenses written under Bills → Electricity")}</p>
        </section>
      )}

      {sorted.length > 0 && (
        <section>
          <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("রিডিংগুলো", "Readings")}</h3>
          <div className={`${CARD} divide-y divide-slate-100`}>
            {sorted.slice(0, 12).map((r, i) => {
              const prev = sorted[i + 1];
              return (
                <SwipeRow key={r.id} onDelete={() => remove(r)}>
                  <div className="flex items-center justify-between gap-3 bg-white px-4 py-3">
                    <span className="text-sm font-semibold text-slate-900">{shortDate(r.on, lang)}</span>
                    <span className="text-right">
                      <span className="font-num block text-sm font-bold text-slate-900">{bn(r.reading, lang)}</span>
                      {prev && <span className="block text-[10px] text-slate-500">{t(`+${bn(Math.round((r.reading - prev.reading) * 10) / 10, lang)} ইউনিট`, `+${Math.round((r.reading - prev.reading) * 10) / 10} units`)}</span>}
                    </span>
                  </div>
                </SwipeRow>
              );
            })}
          </div>
        </section>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          `আবাসিক (LT-A) দর, ${monthLabel(TARIFF_FROM, lang)}-এর বিল থেকে, অনলাইনের হিসাব থেকে নেওয়া: আন্দাজ মাত্র। আপনার বিলের সাথে না মিললে "দর ও লোড" থেকে বদলে নিন। ${bn(LIFELINE, lang)} ইউনিট বা কম হলে সব ইউনিট লাইফলাইন দামে।`,
          `Residential (LT-A) rates from the ${monthLabel(TARIFF_FROM, lang)} bill, taken from calculators online: an estimate only. If your bill differs, change them under "Rates". At ${LIFELINE} units or fewer every unit is at the lifeline rate.`,
        )}
      </p>

      {settings && <SetupSheet setup={setup} onClose={() => setSettings(false)} />}
    </div>
  );
}

function SetupSheet({ setup, onClose }: { setup: PowerSetup; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const s = (n: number) => String(n);
  const [load, setLoad] = useState(s(setup.load));
  const [rent, setRent] = useState(s(setup.rent));
  const [vat, setVat] = useState(s(setup.tariff.vat));
  const [demand, setDemand] = useState(s(setup.tariff.demand));
  const [lifeline, setLifeline] = useState(s(setup.tariff.lifeline));
  const [rates, setRates] = useState(setup.tariff.steps.map((x) => s(x.rate)));
  const [error, setError] = useState("");
  const field = "font-num min-h-10 w-24 rounded-xl border border-slate-200 bg-white px-3 text-right text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500";
  const row = (label: string, value: string, set: (v: string) => void, id: string) => (
    <div key={id} className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="min-w-0 text-xs text-slate-700">
        {label}
      </label>
      <input id={id} inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} className={field} />
    </div>
  );
  const stepName = (i: number) => {
    const from = i === 0 ? 0 : (TARIFF.steps[i - 1].upTo ?? 0) + 1;
    const to = TARIFF.steps[i].upTo;
    return to === null ? t(`${bn(from, lang)}-এর বেশি ইউনিট`, `Above ${from - 1} units`) : t(`${bn(from, lang)}–${bn(to, lang)} ইউনিট`, `${from}–${to} units`);
  };

  return (
    <Sheet title={t("দর ও লোড", "Rates and load")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const n = (v: string) => parseAmountInput(v);
          const all = [load, rent, vat, demand, lifeline, ...rates].map(n);
          if (all.some((v) => v === null || !(v >= 0))) return setError(t("সব ঘরে সংখ্যা দিন।", "Fill every box with a number."));
          save({
            load: n(load)!,
            rent: n(rent)!,
            tariff: { lifeline: n(lifeline)!, steps: TARIFF.steps.map((x, i) => ({ upTo: x.upTo, rate: n(rates[i])! })), demand: n(demand)!, vat: n(vat)! },
          });
          onClose();
        }}
        className="space-y-3 px-5 pb-5 pt-4"
      >
        <p className="text-[11px] leading-relaxed text-slate-500">{t("অনুমোদিত লোড বিলের কাগজে বা মিটারের কার্ডে লেখা থাকে। শুধু এই ফোনে রাখা থাকে।", "The sanctioned load is on your bill or meter card. Kept on this phone only.")}</p>
        {row(t("অনুমোদিত লোড (কিলোওয়াট)", "Sanctioned load (kW)"), load, setLoad, "pwLoad")}
        {row(t("ডিমান্ড চার্জ (প্রতি কিলোওয়াট)", "Demand charge (per kW)"), demand, setDemand, "pwDemand")}
        {row(t("মিটার ভাড়া (মাসে)", "Meter rent (a month)"), rent, setRent, "pwRent")}
        {row(t("ভ্যাট (%)", "VAT (%)"), vat, setVat, "pwVat")}
        <p className="pt-1 text-xs font-bold text-slate-700">{t("প্রতি ইউনিটের দর", "Rate a unit")}</p>
        {row(t(`লাইফলাইন (০–${bn(LIFELINE, lang)}, সব ইউনিট)`, `Lifeline (0–${LIFELINE}, every unit)`), lifeline, setLifeline, "pwLife")}
        {rates.map((r, i) => row(stepName(i), r, (v) => setRates((x) => x.map((y, j) => (j === i ? v : y))), `pwStep${i}`))}
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" className="min-h-12 w-full rounded-full bg-brand font-bold text-white">
          {t("সেভ করুন", "Save")}
        </button>
        <button
          type="button"
          onClick={() => {
            save(null);
            onClose();
          }}
          className="min-h-11 w-full rounded-full text-xs font-bold text-slate-600"
        >
          {t("আগের দরে ফিরুন", "Back to the built-in rates")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function PowerClient(props: import("react").ComponentProps<typeof PowerView>) {
  useRememberScreen("power", props);
  return <PowerShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function PowerRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="power" fallback={children} view={(props: import("react").ComponentProps<typeof PowerView>) => <PowerShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function PowerShown(props: import("react").ComponentProps<typeof PowerView>) {
  return <PowerView {...useWaitingItems(props, applyPower)} />;
}
