"use client";

import { ArrowLeft, Info, Landmark, Lightbulb } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { IncomeGate } from "@/components/PrivateIncome";
import { parseAmountInput } from "@/lib/budget";
import { nameIn } from "@/lib/categories";
import { bn, money, monthLabel } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { SALARY_CATEGORY } from "@/lib/salary";
import { isPayer, NOT_TAXED_AT_FIRST, PAYERS, rulesFor, taxFor, wholeYear, type Payer } from "@/lib/tax";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

interface Year {
  start: number;
  from: string;
  to: string;
  /** Income written down, by category. */
  income: { category: string; amount: number }[];
  /** What the savings schemes put towards the rebate. */
  invest: number;
}

/** What is set on this phone: who pays, the categories left out, and each year's own figures. */
interface Settings {
  payer: Payer;
  first: boolean;
  /** Income categories not counted as taxable. */
  off: string[];
  /** Categories counted that would be left out at first. */
  on: string[];
  years: Record<string, { other?: number; invest?: number; paid?: number }>;
}

const KEY = "walletbot:tax";
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function readRaw() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function parse(raw: string | null): Settings {
  const base: Settings = { payer: "general", first: false, off: [], on: [], years: {} };
  if (!raw) return base;
  try {
    const v = JSON.parse(raw) as Partial<Settings>;
    return {
      payer: isPayer(v.payer) ? v.payer : "general",
      first: !!v.first,
      off: Array.isArray(v.off) ? v.off.filter((x) => typeof x === "string") : [],
      on: Array.isArray(v.on) ? v.on.filter((x) => typeof x === "string") : [],
      years: v.years && typeof v.years === "object" ? v.years : {},
    };
  } catch {
    return base;
  }
}
function save(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Kept for this view only.
  }
  listeners.forEach((fn) => fn());
}

const PAYER_LABEL = (t: T): Record<Payer, string> => ({
  general: t("সাধারণ", "General"),
  woman: t("নারী / ৬৫+", "Woman / 65+"),
  disabled: t("প্রতিবন্ধী / তৃতীয় লিঙ্গ", "Disabled / third gender"),
  fighter: t("যুদ্ধাহত মুক্তিযোদ্ধা", "War-wounded freedom fighter"),
});

const pct = (rate: number, lang: Lang) => `${bn(Math.round(rate * 100), lang)}%`;
/** "জুলাই ২০২৬ – জুন ২০২৭". */
const span = (y: Pick<Year, "from" | "to">, lang: Lang) => `${monthLabel(y.from.slice(0, 7), lang)} – ${monthLabel(y.to.slice(0, 7), lang)}`;
/** "২০২৭-২৮": the tax year an income year's tax is paid in. */
const taxYear = (start: number, lang: Lang) => `${bn(start + 1, lang).replace(/[,،]/g, "")}-${bn((start + 2) % 100, lang)}`;

/**
 * An estimate of the income tax for this income year (or the last), from the income written down:
 * salary with its third left out, the slabs, the rebate for investing, and what is still to pay.
 */
function TaxView({ years, today }: { years: Year[]; today: string }) {
  const t = useT();
  const lang = useLang();
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const settings = parse(raw);
  const [which, setWhich] = useState(0);
  const [whole, setWhole] = useState(true);
  const year = years[which] ?? years[0];
  const rules = rulesFor(year.start);
  const own = settings.years[String(year.start)] ?? {};
  const running = today <= year.to && today >= year.from;

  const counted = (c: string) => (NOT_TAXED_AT_FIRST.has(c) ? settings.on.includes(c) : !settings.off.includes(c));
  const salarySoFar = year.income.filter((i) => i.category === SALARY_CATEGORY).reduce((s, i) => s + i.amount, 0);
  const otherSoFar = year.income.filter((i) => i.category !== SALARY_CATEGORY && counted(i.category)).reduce((s, i) => s + i.amount, 0);
  const pace = (n: number) => (running && whole ? wholeYear(n, year.from, year.to, today).sum : n);
  const share = running ? wholeYear(1, year.from, year.to, today).share : 1;
  const salary = pace(salarySoFar);
  const other = pace(otherSoFar) + (own.other ?? 0);
  const invest = year.invest + (own.invest ?? 0);
  const r = taxFor({ salary, other, invest, payer: settings.payer, first: settings.first, paid: own.paid ?? 0 }, rules);

  const set = (change: Partial<Settings>) => save({ ...settings, ...change });
  const setOwn = (field: "other" | "invest" | "paid", value: number) =>
    set({ years: { ...settings.years, [year.start]: { ...own, [field]: value } } });
  const toggle = (c: string) => {
    if (NOT_TAXED_AT_FIRST.has(c)) set({ on: counted(c) ? settings.on.filter((x) => x !== c) : [...settings.on, c] });
    else set({ off: counted(c) ? [...settings.off, c] : settings.off.filter((x) => x !== c) });
  };

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("আয়কর", "Income tax")}</h2>
        <p className="text-xs text-slate-500">{t("লেখা আয় থেকে আনুমানিক হিসাব", "An estimate from the income written down")}</p>
      </div>

      <div role="radiogroup" aria-label={t("আয়বর্ষ", "Income year")} className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
        {years.map((y, i) => (
          <button
            key={y.start}
            type="button"
            role="radio"
            aria-checked={which === i}
            tabIndex={which === i ? 0 : -1}
            onClick={() => setWhich(i)}
            className={`min-h-12 rounded-xl px-2 text-left ${which === i ? "bg-white shadow-sm" : ""}`}
          >
            <span className={`block text-xs ${which === i ? "font-bold text-slate-900" : "font-semibold text-slate-600"}`}>
              {i === 0 ? t("চলতি আয়বর্ষ", "This income year") : t("গত আয়বর্ষ", "Last income year")}
            </span>
            <span className="block truncate text-[10px] text-slate-500">{span(y, lang)}</span>
          </button>
        ))}
      </div>

      <IncomeGate>
        <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-indigo-600 via-indigo-700 to-indigo-950 p-5 text-white shadow-lg shadow-indigo-700/20">
          <p className="text-xs font-medium text-indigo-100">
            {t(`আনুমানিক কর · করবর্ষ ${taxYear(year.start, lang)}`, `Estimated tax · tax year ${taxYear(year.start, "en")}`)}
          </p>
          <p className="font-num mt-1 text-3xl font-extrabold tracking-tight">{money(r.tax)}</p>
          <p className="mt-1 text-xs text-indigo-100">
            {r.tax === 0
              ? t(`করযোগ্য আয় করমুক্ত সীমা ${money(r.free)}-এর মধ্যে`, `Taxable income is within the ${money(r.free)} tax-free limit`)
              : r.paid > 0
                ? r.left > 0
                  ? t(`কাটা হয়েছে ${money(r.paid)}, আরও দিতে হবে ${money(r.left)}`, `${money(r.paid)} paid already, ${money(r.left)} still to pay`)
                  : t(`কাটা হয়েছে ${money(r.paid)}: আর দিতে হবে না`, `${money(r.paid)} paid already: nothing more to pay`)
                : t(`মাসে প্রায় ${money(Math.round(r.tax / 12))}`, `About ${money(Math.round(r.tax / 12))} a month`)}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-indigo-100">{t("মোট আয়", "Income")}</p>
              <p className="font-num text-sm font-bold">{money(r.income)}</p>
            </div>
            <div>
              <p className="text-indigo-100">{t("করযোগ্য আয়", "Taxable income")}</p>
              <p className="font-num text-sm font-bold">{money(r.taxable)}</p>
            </div>
          </div>
          {running && share < 1 && (
            <label className="mt-3 flex min-h-11 items-center gap-2 text-xs text-indigo-50">
              <input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} className="h-4 w-4 accent-white" />
              {t(
                `বছরের বাকি সময়ও এভাবে আয় হবে ধরে (${bn(Math.round(share * 100), lang)}% সময় গেছে)`,
                `Assume the rest of the year goes the same (${Math.round(share * 100)}% of it gone)`,
              )}
            </label>
          )}
        </section>

        {r.saves > 0 && (
          <p className="flex gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs leading-relaxed text-emerald-900">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            {t(
              `জুনের মধ্যে আরও ${money(r.investMore)} সঞ্চয়পত্র, DPS, জীবন বীমা বা শেয়ারে রাখলে করে ${money(r.saves)} বাঁচবে।`,
              `Put ${money(r.investMore)} more into savings certificates, a DPS, life insurance or shares by June, and save ${money(r.saves)} in tax.`,
            )}
          </p>
        )}

        <section className={`${CARD} divide-y divide-slate-100`}>
          <h3 className="px-4 pb-2 pt-3.5 text-sm font-bold text-slate-900">{t("আয়", "Income")}</h3>
          {year.income.length === 0 && <p className="px-4 py-3 text-xs text-slate-500">{t("এ বছরে কোনো আয় লেখা নেই।", "No income written down in this year.")}</p>}
          {year.income.map((i) => {
            const salaryRow = i.category === SALARY_CATEGORY;
            const on = salaryRow || counted(i.category);
            return (
              <label key={i.category} className={`flex min-h-12 items-center gap-3 px-4 py-2 ${salaryRow ? "" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={salaryRow}
                  onChange={() => toggle(i.category)}
                  className="h-4 w-4 shrink-0 accent-indigo-600"
                  aria-label={t(`${nameIn(i.category, lang)}: করযোগ্য`, `${nameIn(i.category, lang)}: taxable`)}
                />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-semibold ${on ? "text-slate-900" : "text-slate-400"}`}>{nameIn(i.category, lang)}</span>
                  {salaryRow && (
                    <span className="block text-[11px] text-slate-500">
                      {t(`এর ${money(r.salaryFree)} করমুক্ত (তিন ভাগের এক, সর্বোচ্চ ৫ লাখ)`, `${money(r.salaryFree)} of it tax-free (a third, at most 5 lakh)`)}
                    </span>
                  )}
                </span>
                <span className={`font-num shrink-0 text-sm font-bold ${on ? "text-slate-900" : "text-slate-400"}`}>{money(i.amount)}</span>
              </label>
            );
          })}
          <AmountRow key={`other-${year.start}`} id="taxOther" label={t("অ্যাপে লেখা নেই এমন আয়", "Income not written here")} value={own.other ?? 0} onChange={(v) => setOwn("other", v)} />
        </section>

        <section className={`${CARD} space-y-2.5 p-4`}>
          <h3 className="text-sm font-bold text-slate-900">{t("করদাতা", "Taxpayer")}</h3>
          <div role="radiogroup" aria-label={t("করদাতা", "Taxpayer")} className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
            {PAYERS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={settings.payer === p}
                tabIndex={settings.payer === p ? 0 : -1}
                onClick={() => set({ payer: p })}
                className={`min-h-11 rounded-xl px-1 text-[11px] leading-tight ${settings.payer === p ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
              >
                {PAYER_LABEL(t)[p]}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">{t(`করমুক্ত সীমা ${money(r.free)}`, `Tax-free limit ${money(r.free)}`)}</p>
          <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={settings.first} onChange={(e) => set({ first: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
            {t("প্রথমবার রিটার্ন দিচ্ছি (ন্যূনতম কর ৳১,০০০)", "My first return (minimum tax ৳1,000)")}
          </label>
        </section>

        <section className={`${CARD} divide-y divide-slate-100`}>
          <h3 className="px-4 pb-2 pt-3.5 text-sm font-bold text-slate-900">{t("বিনিয়োগ ও রেয়াত", "Investment rebate")}</h3>
          {year.invest > 0 && (
            <p className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 text-slate-700">
                {t("DPS ও সঞ্চয়পত্র (এই অ্যাপে)", "DPS and savings certificates (here)")}
                <span className="block text-[11px] text-slate-500">{t("DPS বছরে সর্বোচ্চ ১ লাখ ২০ হাজার ধরা হয়", "A DPS counts up to 1.2 lakh a year")}</span>
              </span>
              <span className="font-num shrink-0 font-bold text-slate-900">{money(year.invest)}</span>
            </p>
          )}
          <AmountRow key={`invest-${year.start}`} id="taxInvest" label={t("অন্য বিনিয়োগ (বীমা, শেয়ার, ...)", "Other investment (insurance, shares, ...)")} value={own.invest ?? 0} onChange={(v) => setOwn("invest", v)} />
          <p className="flex items-center justify-between px-4 py-2.5 text-sm">
            <span className="text-slate-700">{t("রেয়াত", "Rebate")}</span>
            <span className="font-num font-bold text-emerald-700">−{money(r.rebate)}</span>
          </p>
        </section>

        <section className={`${CARD} divide-y divide-slate-100`}>
          <h3 className="px-4 pb-2 pt-3.5 text-sm font-bold text-slate-900">{t("হিসাব", "Working")}</h3>
          <Line label={t("করযোগ্য আয়", "Taxable income")} value={money(r.taxable)} />
          <Line label={t("প্রথম অংশ, করমুক্ত", "First part, tax-free")} value={money(Math.min(r.taxable, r.free))} sub="0%" />
          {r.slabs.map((s, i) => (
            <Line key={i} label={t(`পরের ${money(s.amount)}`, `Next ${money(s.amount)}`)} value={money(s.tax)} sub={pct(s.rate, lang)} />
          ))}
          {r.rebate > 0 && <Line label={t("বিনিয়োগ রেয়াত", "Investment rebate")} value={`−${money(r.rebate)}`} />}
          {r.minimum !== null && <Line label={t("ন্যূনতম কর ধরা হলো", "Minimum tax applies")} value={money(r.minimum)} />}
          <Line label={t("কর", "Tax")} value={money(r.tax)} bold />
          <AmountRow key={`paid-${year.start}`} id="taxPaid" label={t("কেটে রাখা / অগ্রিম কর (TDS, AIT)", "Tax taken at source / paid ahead")} value={own.paid ?? 0} onChange={(v) => setOwn("paid", v)} />
          <Line label={t("আরও দিতে হবে", "Still to pay")} value={money(r.left)} bold />
        </section>
      </IncomeGate>

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          `এটা আনুমানিক হিসাব, আইনি পরামর্শ নয়: অর্থ আইন ২০২৬ ধরে (করমুক্ত সীমা ৪ লাখ, তারপর ১০% থেকে ৩০%; রেয়াত বিনিয়োগের ১০% বা আয়ের ৩%, যেটা কম, সর্বোচ্চ সাড়ে ৭ লাখ)। এখানে যা বসান তা শুধু এই ফোনে থাকে। রিটার্ন জমার শেষ দিন সাধারণত ৩০ নভেম্বর; দরকারে কর আইনজীবীর সাথে কথা বলুন।`,
          `An estimate, not tax advice, by the Finance Act 2026 (4 lakh tax-free, then 10% to 30%; the rebate is the lower of 10% of investment and 3% of income, up to 7.5 lakh). What you enter here stays on this phone. Returns are usually due by 30 November; ask a tax lawyer when it matters.`,
        )}
      </p>
      <p className="flex items-center gap-1.5 px-1 text-[11px] text-slate-400">
        <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
        {t(`আয়বর্ষ ${span(year, lang)}`, `Income year ${span(year, lang)}`)}
      </p>
    </div>
  );
}

function Line({ label, value, sub, bold = false }: { label: string; value: string; sub?: string; bold?: boolean }) {
  return (
    <p className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
      <span className={`min-w-0 truncate ${bold ? "font-bold text-slate-900" : "text-slate-700"}`}>
        {label}
        {sub && <span className="ml-1.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{sub}</span>}
      </span>
      <span className={`font-num shrink-0 ${bold ? "text-base font-extrabold text-slate-900" : "font-bold text-slate-800"}`}>{value}</span>
    </p>
  );
}

/** A sum typed in, saved as it is typed. */
function AmountRow({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(value ? String(value) : "");
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2">
      <label htmlFor={id} className="min-w-0 text-sm text-slate-700">
        {label}
      </label>
      <input
        id={id}
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseAmountInput(e.target.value);
          onChange(v !== null && v >= 0 && v < 1e11 ? v : 0);
        }}
        placeholder="0"
        className="h-10 w-32 shrink-0 rounded-xl border border-line bg-card px-3 text-right font-semibold outline-none focus:border-brand"
      />
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function TaxClient(props: import("react").ComponentProps<typeof TaxView>) {
  useRememberScreen("tax", props);
  return <TaxView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function TaxRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="tax" fallback={children} view={(props: import("react").ComponentProps<typeof TaxView>) => <TaxView {...props} />} />;
}
