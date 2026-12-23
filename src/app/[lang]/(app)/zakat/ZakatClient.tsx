"use client";

import { ArrowLeft, HandCoins, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { parseAmountInput } from "@/lib/budget";
import { money, shortDate } from "@/lib/format";
import type { zakatMetals } from "@/lib/gold";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";

/** Nisab, in vori (1 vori = 1 tola = 11.664 g): 7.5 of gold or 52.5 of silver. */
const NISAB_GOLD_VORI = 7.5;
const NISAB_SILVER_VORI = 52.5;
const RATE = 0.025;

/** A typed number (Bangla digits and commas allowed); 0 when empty or not a number. */
const num = (raw: string) => {
  const n = parseAmountInput(raw);
  return n !== null && Number.isFinite(n) ? n : 0;
};
const given = (raw: string) => num(raw) > 0;

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";
const INPUT =
  "font-num w-32 rounded-lg bg-slate-50 px-2.5 py-1.5 text-right text-sm font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

function Field({ id, label, hint, value, onChange, unit = "৳" }: { id: string; label: string; hint?: string; value: string; onChange: (v: string) => void; unit?: string }) {
  return (
    <label htmlFor={id} className="flex items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-slate-800">{label}</span>
        {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
      </span>
      <span className="text-xs text-slate-400">{unit}</span>
      <input id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" className={INPUT} />
    </label>
  );
}

/**
 * Zakat on the user's wealth: 2.5% of what they own, less what they owe, when that reaches the
 * nisab. Cash and dues start from the app's figures; gold and silver prices are typed in, since
 * they change every day. Nothing here is saved.
 */
function ZakatView({
  cash,
  owedToMe,
  iOwe,
  metals,
  ratesOn = null,
}: {
  cash: number | null;
  owedToMe: number;
  iOwe: number;
  /** Gold and silver weighed on the worth screen, at the rates set there. Optional: a kept screen may lack it. */
  metals?: ReturnType<typeof zakatMetals>;
  ratesOn?: string | null;
}) {
  const t = useT();
  const lang = useLang();
  const start = (n: number | null) => (n ? String(Math.round(n)) : "");
  const weight = (n: number | undefined) => (n ? String(n) : "");
  const fromWorth = !!metals && (metals.goldVori > 0 || metals.silverVori > 0);
  const [v, setV] = useState({
    cash: start(cash),
    savings: "",
    goldVori: weight(metals?.goldVori),
    goldPrice: start(metals?.goldPrice ?? null),
    silverVori: weight(metals?.silverVori),
    silverPrice: start(metals?.silverPrice ?? null),
    business: "",
    owedToMe: start(owedToMe),
    iOwe: start(iOwe),
  });
  const [basis, setBasis] = useState<"silver" | "gold">("silver");
  const set = (k: keyof typeof v) => (value: string) => setV((all) => ({ ...all, [k]: value }));

  const gold = num(v.goldVori) * num(v.goldPrice);
  const silver = num(v.silverVori) * num(v.silverPrice);
  const assets = num(v.cash) + num(v.savings) + gold + silver + num(v.business) + num(v.owedToMe);
  const net = Math.max(0, assets - num(v.iOwe));
  const price = basis === "silver" ? v.silverPrice : v.goldPrice;
  const nisab = given(price) ? num(price) * (basis === "silver" ? NISAB_SILVER_VORI : NISAB_GOLD_VORI) : null;
  const due = nisab !== null && net >= nisab;
  const zakat = Math.round(net * RATE);

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <h2 className="text-lg font-bold text-slate-900">{t("যাকাত হিসাব", "Zakat calculator")}</h2>

      {/* Result */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-5 text-white shadow-lg shadow-emerald-700/20">
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-100">
          <HandCoins className="h-4 w-4" />
          {t("আপনার যাকাত (২.৫%)", "Your zakat (2.5%)")}
        </div>
        <p className="font-num mt-1 text-3xl font-extrabold tracking-tight">{nisab === null || due ? money(zakat) : money(0)}</p>
        <p className="mt-2 text-xs leading-relaxed text-emerald-50">
          {nisab === null
            ? t(
                `নিসাব জানতে নিচে ${basis === "silver" ? "রুপার" : "সোনার"} এক ভরির দাম দিন।`,
                `Enter the price of one vori of ${basis === "silver" ? "silver" : "gold"} below to know the nisab.`,
              )
            : due
              ? t(`মোট সম্পদ ${money(net)}, নিসাব ${money(nisab)}। যাকাত ফরজ।`, `Net wealth ${money(net)}, nisab ${money(nisab)}. Zakat is due.`)
              : t(`মোট সম্পদ ${money(net)}, নিসাব ${money(nisab)}-এর কম। যাকাত ফরজ নয়।`, `Net wealth ${money(net)} is under the nisab of ${money(nisab)}. No zakat is due.`)}
        </p>
      </section>

      {/* Nisab basis */}
      <div className={`${CARD} p-1.5`} role="radiogroup" aria-label={t("নিসাব কিসে ধরবেন", "Nisab measured in")}>
        <div className="grid grid-cols-2 gap-1.5">
          {(["silver", "gold"] as const).map((b) => (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={basis === b}
              onClick={() => setBasis(b)}
              className={`rounded-2xl px-3 py-2 text-xs font-bold transition ${basis === b ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >
              {b === "silver" ? t("রুপা দিয়ে নিসাব (৫২.৫ ভরি)", "Silver nisab (52.5 vori)") : t("সোনা দিয়ে নিসাব (৭.৫ ভরি)", "Gold nisab (7.5 vori)")}
            </button>
          ))}
        </div>
      </div>

      {/* What you own */}
      <div>
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("আপনার সম্পদ", "What you own")}</h3>
        <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
          <Field
            id="z-cash"
            label={t("নগদ ও ওয়ালেট", "Cash and wallets")}
            hint={cash === null ? t("ক্যাশ, বিকাশ, নগদ, ব্যাংক মিলিয়ে", "Cash, bKash, Nagad and bank together") : t("ওয়ালেটের আসল ব্যালেন্স থেকে", "From your wallets' real balances")}
            value={v.cash}
            onChange={set("cash")}
          />
          <Field id="z-savings" label={t("সঞ্চয়পত্র, FDR, DPS, শেয়ার", "Savings certificates, FDR, DPS, shares")} value={v.savings} onChange={set("savings")} />
          {fromWorth && (
            <p className="bg-amber-50 px-4 py-2.5 text-[11px] text-amber-900">
              {t("সোনা-রুপার ওজন আর দর মোট সম্পদ পাতা থেকে নেওয়া", "Gold and silver weights and prices come from the Net worth page")}
              {ratesOn ? t(` (${shortDate(ratesOn, lang)}-এর দর)`, ` (rates of ${shortDate(ratesOn, lang)})`) : ""}
              {" · "}
              <Link href="/worth" className="font-bold underline">
                {t("বদলান", "Change")}
              </Link>
            </p>
          )}
          <Field id="z-gold" label={t("সোনা", "Gold")} hint={t("কত ভরি আছে", "How many vori you have")} value={v.goldVori} onChange={set("goldVori")} unit={t("ভরি", "vori")} />
          <Field id="z-gold-price" label={t("সোনার দাম (প্রতি ভরি)", "Gold price (per vori)")} hint={t("আপনার সোনার ক্যারেটের আজকের দর", "Today's price for your gold's karat")} value={v.goldPrice} onChange={set("goldPrice")} />
          <Field id="z-silver" label={t("রুপা", "Silver")} hint={t("কত ভরি আছে", "How many vori you have")} value={v.silverVori} onChange={set("silverVori")} unit={t("ভরি", "vori")} />
          <Field id="z-silver-price" label={t("রুপার দাম (প্রতি ভরি)", "Silver price (per vori)")} hint={t("আজকের দর", "Today's price")} value={v.silverPrice} onChange={set("silverPrice")} />
          <Field id="z-business" label={t("ব্যবসার মাল", "Business stock")} hint={t("বিক্রির জন্য রাখা মালের দাম", "Value of goods kept for sale")} value={v.business} onChange={set("business")} />
          <Field id="z-owed" label={t("পাওনা টাকা", "Money owed to you")} hint={t("যা ফেরত পাওয়ার আশা আছে", "What you expect to get back")} value={v.owedToMe} onChange={set("owedToMe")} />
        </div>
      </div>

      {/* What you owe */}
      <div>
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("বাদ যাবে", "Taken off")}</h3>
        <div className={`${CARD} overflow-hidden`}>
          <Field id="z-debt" label={t("আপনার দেনা", "What you owe")} hint={t("এখনই শোধ করার মতো ঋণ", "Debts due to be paid now")} value={v.iOwe} onChange={set("iOwe")} />
        </div>
      </div>

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {t(
          "যাকাত ফরজ হয় যখন নিসাব পরিমাণ সম্পদ পুরো এক চান্দ্র বছর থাকে। ব্যবহারের জিনিস (বাড়ি, গাড়ি, আসবাব) ধরা হয় না। এটা একটা আনুমানিক হিসাব; নিশ্চিত হতে একজন আলেমের পরামর্শ নিন। কিছুই সেভ হয় না।",
          "Zakat is due when wealth at or above the nisab has been held for a full lunar year. Things you use (home, car, furniture) don't count. This is an estimate; ask a scholar to be sure. Nothing here is saved.",
        )}
      </p>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function ZakatClient(props: import("react").ComponentProps<typeof ZakatView>) {
  useRememberScreen("zakat", props);
  return <ZakatView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function ZakatRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="zakat" fallback={children} view={(props: import("react").ComponentProps<typeof ZakatView>) => <ZakatView {...props} />} />;
}
