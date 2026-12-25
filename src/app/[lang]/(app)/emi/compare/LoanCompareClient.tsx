"use client";

import LineInput from "@/components/LineInput";
import { ArrowLeft, BadgeCheck, Info, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { parseAmountInput } from "@/lib/budget";
import { bn, money } from "@/lib/format";
import { tFor, type Lang } from "@/lib/i18n";
import { useLang } from "@/components/LangProvider";
import { cheapest, loanCost, type LoanCost, type LoanMethod, type LoanOffer } from "@/lib/loan";
import { radioKeys } from "@/lib/radio-keys";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";
/** At most this many offers side by side. */
const MOST = 3;

/** An offer as typed: text in each field, worked out once it reads as numbers. */
interface Draft {
  id: number;
  name: string;
  amount: string;
  count: string;
  perYear: 12 | 52;
  method: LoanMethod;
  rate: string;
  installment: string;
  fee: string;
}

/** Two offers to start from, so the difference between flat and reducing shows at once. */
const START: Draft[] = [
  { id: 1, name: "", amount: "100000", count: "12", perYear: 12, method: "flat", rate: "12", installment: "", fee: "" },
  { id: 2, name: "", amount: "100000", count: "12", perYear: 12, method: "reducing", rate: "18", installment: "", fee: "" },
];

const num = (s: string) => {
  const n = parseAmountInput(s);
  return n === null || Number.isNaN(n) ? 0 : n;
};
const toOffer = (d: Draft): LoanOffer => ({
  amount: num(d.amount),
  count: Math.trunc(num(d.count)),
  perYear: d.perYear,
  method: d.method,
  rate: num(d.rate),
  installment: num(d.installment),
  fee: num(d.fee),
});

/** A percent with one decimal, in the page's digits. */
const pct = (n: number, lang: Lang) => `${bn(Math.round(n * 10) / 10, lang)}%`;

function Choice<V extends string | number>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          tabIndex={value === o.value ? 0 : -1}
          onClick={() => onChange(o.value)}
          className={`min-h-10 flex-1 rounded-xl px-1.5 text-xs ${value === o.value ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, value, onChange, suffix, wide = false }: { label: string; value: string; onChange: (v: string) => void; suffix?: string; wide?: boolean }) {
  return (
    <label className={`block ${wide ? "col-span-2" : ""}`}>
      <span className="text-[11px] font-semibold text-slate-600">{label}</span>
      <span className="mt-1 flex items-center rounded-2xl border border-slate-200 bg-white focus-within:border-emerald-500">
        <LineInput
          value={value}
          onChange={(e) => onChange(e.target.value)}
          inputMode="decimal"
          className="font-num min-h-11 w-full min-w-0 rounded-2xl bg-transparent px-3 text-sm font-semibold text-slate-900 outline-none"
        />
        {suffix && <span className="shrink-0 pr-3 text-xs text-slate-500">{suffix}</span>}
      </span>
    </label>
  );
}

/** One offer: what it is, then what it really costs. */
function OfferCard({
  d,
  n,
  cost,
  best,
  lang,
  onChange,
  onRemove,
}: {
  d: Draft;
  n: number;
  cost: LoanCost | null;
  best: boolean;
  lang: Lang;
  onChange: (d: Draft) => void;
  onRemove?: () => void;
}) {
  const t = tFor(lang);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => onChange({ ...d, [k]: v });
  const title = d.name.trim() || t(`অফার ${bn(n, lang)}`, `Offer ${n}`);
  const per = d.perYear === 52 ? t("সপ্তাহে", "a week") : t("মাসে", "a month");

  return (
    <section className={`${CARD} ${best ? "ring-2 ring-emerald-500" : ""}`} aria-label={title}>
      <div className="flex items-center gap-2 px-4 pt-3.5">
        <LineInput
          value={d.name}
          onChange={(e) => set("name", e.target.value.slice(0, 40))}
          placeholder={t(`অফার ${bn(n, lang)} (যেমন: ব্যাংক, NGO)`, `Offer ${n} (a bank, an NGO)`)}
          aria-label={t("অফারের নাম", "Offer name")}
          className="min-h-10 min-w-0 flex-1 rounded-xl bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:text-slate-400"
        />
        {best && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> {t("সবচেয়ে সস্তা", "Cheapest")}
          </span>
        )}
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={t(`${title} সরান`, `Remove ${title}`)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 px-4 pb-4 pt-2">
        <Field label={t("লোনের টাকা", "Loan amount")} value={d.amount} onChange={(v) => set("amount", v)} suffix="৳" />
        <Field label={t("কিস্তির সংখ্যা", "Installments")} value={d.count} onChange={(v) => set("count", v)} suffix={t("টি", "")} />
        <div className="col-span-2">
          <Choice
            label={t("কিস্তি কত দিন পরপর", "How often")}
            value={d.perYear}
            onChange={(v) => set("perYear", v)}
            options={[
              { value: 12, label: t("মাসিক", "Monthly") },
              { value: 52, label: t("সাপ্তাহিক", "Weekly") },
            ]}
          />
        </div>
        <div className="col-span-2">
          <Choice
            label={t("সুদ কীভাবে বলা হয়েছে", "How the interest is given")}
            value={d.method}
            onChange={(v) => set("method", v)}
            options={[
              { value: "flat", label: t("ফ্ল্যাট সুদ", "Flat rate") },
              { value: "reducing", label: t("ক্রমহ্রাসমান", "Reducing") },
              { value: "installment", label: t("কিস্তির অঙ্ক", "Installment") },
            ]}
          />
        </div>
        {d.method === "installment" ? (
          <Field label={t(`প্রতি কিস্তি (${per})`, `Each installment (${per})`)} value={d.installment} onChange={(v) => set("installment", v)} suffix="৳" />
        ) : (
          <Field label={t("সুদের হার (বছরে)", "Rate (a year)")} value={d.rate} onChange={(v) => set("rate", v)} suffix="%" />
        )}
        <Field label={t("শুরুতে ফি, বীমা ইত্যাদি", "Fees at the start")} value={d.fee} onChange={(v) => set("fee", v)} suffix="৳" />
      </div>

      {cost ? (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-3.5">
          <p className="text-[11px] font-semibold text-slate-600">{t("আসল সুদ, ব্যাংকের হিসাবে বছরে", "The real rate, as a bank quotes it")}</p>
          <p className={`font-num text-2xl font-extrabold ${best ? "text-emerald-700" : "text-slate-900"}`}>{pct(cost.apr, lang)}</p>
          {d.method === "flat" && num(d.rate) > 0 && (
            <p className="mt-0.5 text-xs text-slate-600">
              {t(`ফ্ল্যাট ${pct(num(d.rate), lang)} আসলে বছরে প্রায় ${pct(cost.apr, lang)}`, `Flat ${pct(num(d.rate), lang)} is really about ${pct(cost.apr, lang)} a year`)}
            </p>
          )}
          <dl className="mt-2.5 grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <dt className="text-slate-600">{t(`কিস্তি ${per}`, `Installment ${per}`)}</dt>
              <dd className="font-num font-bold text-slate-900">{money(cost.installment)}</dd>
            </div>
            <div>
              <dt className="text-slate-600">{t("মোট ফেরত", "Paid back")}</dt>
              <dd className="font-num font-bold text-slate-900">{money(cost.repaid)}</dd>
            </div>
            <div>
              <dt className="text-slate-600">{t("সুদ আর ফি", "Interest and fees")}</dt>
              <dd className="font-num font-bold text-rose-700">{money(cost.cost)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-[11px] text-slate-500">
            {t(`${bn(cost.months, lang)} মাস · বছরে চক্রবৃদ্ধিতে ${pct(cost.effective, lang)}`, `${cost.months} months · ${pct(cost.effective, lang)} compounded over a year`)}
          </p>
        </div>
      ) : (
        <p className="border-t border-slate-100 bg-slate-50 px-4 py-3.5 text-xs text-slate-600">
          {t("টাকা, কিস্তির সংখ্যা আর সুদ বা কিস্তির অঙ্ক দিলে হিসাব দেখাবে।", "Fill in the amount, the installments and the rate or installment to see it.")}
        </p>
      )}
    </section>
  );
}

/** Loan offers side by side, each turned into the rate a bank would quote for it (lib/loan). */
export default function LoanCompareClient() {
  const lang = useLang();
  const t = tFor(lang);
  const [drafts, setDrafts] = useState<Draft[]>(START);
  const costs = drafts.map((d) => loanCost(toOffer(d)));
  const best = cheapest(costs);

  const update = (d: Draft) => setDrafts((all) => all.map((x) => (x.id === d.id ? d : x)));
  const add = () =>
    setDrafts((all) => [...all, { id: Math.max(...all.map((x) => x.id)) + 1, name: "", amount: all[0]?.amount ?? "", count: all[0]?.count ?? "", perYear: 12, method: "flat", rate: "", installment: "", fee: "" }]);

  return (
    <form autoComplete="off" onSubmit={(e) => e.preventDefault()} className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/emi" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("কিস্তি", "Installments")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("লোনের অফার তুলনা", "Compare loan offers")}</h2>
        <p className="text-xs text-slate-500">{t("কোন লোনে আসলে কত সুদ, পাশাপাশি", "What each loan really costs, side by side")}</p>
      </div>

      {best !== null && costs[best] && (
        <p className="rounded-2xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-900" aria-live="polite">
          {t(
            `${drafts[best].name.trim() || `অফার ${bn(best + 1, lang)}`} সবচেয়ে সস্তা: আসল সুদ বছরে ${pct(costs[best]!.apr, lang)}।`,
            `${drafts[best].name.trim() || `Offer ${best + 1}`} is the cheapest: really ${pct(costs[best]!.apr, lang)} a year.`,
          )}
        </p>
      )}

      {drafts.map((d, k) => (
        <OfferCard key={d.id} d={d} n={k + 1} cost={costs[k]} best={best === k} lang={lang} onChange={update} onRemove={drafts.length > 1 ? () => setDrafts((all) => all.filter((x) => x.id !== d.id)) : undefined} />
      ))}

      {drafts.length < MOST && (
        <button type="button" onClick={add} className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 text-sm font-bold text-slate-600 hover:bg-slate-50">
          <Plus className="h-4 w-4" aria-hidden="true" /> {t("আরেকটা অফার", "Another offer")}
        </button>
      )}

      <p className="flex items-start gap-2 rounded-2xl bg-slate-100 p-3.5 text-[11px] leading-relaxed text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {t(
          "ফ্ল্যাট সুদ পুরো টাকার ওপর পুরো সময় ধরে হিসাব হয়, যদিও প্রতি কিস্তিতে দেনা কমে। তাই ফ্ল্যাট সুদ শুনতে কম লাগে। এখানে প্রতিটা অফারকে ব্যাংকের মতো ক্রমহ্রাসমান হারে বদলে দেখানো হয়েছে, শুরুর ফি সহ। এটা আনুমানিক: দেরির জরিমানা বা আগে শোধের নিয়ম ধরা হয়নি।",
          "A flat rate is worked on the whole sum for the whole time, though less is owed after each installment, so it sounds lower than it is. Here each offer is turned into a bank's reducing-balance rate, fees included. An estimate: late fines and paying early are not counted.",
        )}
      </p>
    </form>
  );
}
