"use client";

import LineInput from "@/components/LineInput";
import { Coins, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { parseAmountInput } from "@/lib/budget";
import { bn, money, shortDate } from "@/lib/format";
import { grams, METALS, splitVori, stale, toVori, type Metal, type MetalRates } from "@/lib/gold";
import type { Lang, T } from "@/lib/i18n";
import { runOrKeep } from "@/lib/offline-run";
import { radioKeys } from "@/lib/radio-keys";

/** "২২ ক্যারেট", "সনাতন", "রুপা". */
export function metalName(m: Metal, t: T) {
  if (m === "trad") return t("সনাতন", "Traditional");
  if (m === "silver") return t("রুপা", "Silver");
  return t(`${bn(Number(m))} ক্যারেট`, `${m} karat`);
}

/** "২ ভরি ৪ আনা ৩ রতি", leaving out the parts that are 0. */
export function weightText(vori: number, lang: Lang) {
  const w = splitVori(vori);
  const parts =
    lang === "en"
      ? [w.vori && `${w.vori} vori`, w.ana && `${w.ana} ana`, w.rati && `${w.rati} rati`]
      : [w.vori && `${bn(w.vori, lang)} ভরি`, w.ana && `${bn(w.ana, lang)} আনা`, w.rati && `${bn(w.rati, lang)} রতি`];
  return parts.filter(Boolean).join(" ") || (lang === "en" ? "0 vori" : "০ ভরি");
}

/** The metal, and the weight in vori, ana and rati as a jeweller writes it. */
export function WeightFields({ metal, onMetal, vori, onVori }: { metal: Metal; onMetal: (m: Metal) => void; vori: number; onVori: (v: number) => void }) {
  const t = useT();
  const lang = useLang();
  const start = splitVori(vori);
  const [parts, setParts] = useState({ vori: start.vori ? String(start.vori) : "", ana: start.ana ? String(start.ana) : "", rati: start.rati ? String(start.rati) : "" });
  const set = (k: keyof typeof parts) => (value: string) => {
    const next = { ...parts, [k]: value };
    setParts(next);
    const n = (s: string) => {
      const v = parseAmountInput(s);
      return v === null || Number.isNaN(v) ? 0 : v;
    };
    onVori(toVori(n(next.vori), n(next.ana), n(next.rati)));
  };
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";

  return (
    <div className="space-y-2.5">
      <div role="radiogroup" aria-label={t("কোন সোনা", "Which metal")} className="grid grid-cols-5 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
        {METALS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={metal === m}
            tabIndex={metal === m ? 0 : -1}
            onClick={() => onMetal(m)}
            className={`min-h-11 rounded-xl px-0.5 text-[11px] leading-tight ${metal === m ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
          >
            {metalName(m, t)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ["vori", t("ভরি", "Vori")],
            ["ana", t("আনা", "Ana")],
            ["rati", t("রতি", "Rati")],
          ] as const
        ).map(([k, label]) => (
          <div key={k} className={box}>
            <label htmlFor={`wt-${k}`} className="text-xs text-muted">
              {label}
            </label>
            <LineInput id={`wt-${k}`} inputMode="decimal" value={parts[k]} onChange={(e) => set(k)(e.target.value)} placeholder="0" className="w-full min-w-0 bg-transparent font-semibold outline-none" />
          </div>
        ))}
      </div>
      {vori > 0 && <p className="px-1 text-[11px] text-slate-500">{t(`প্রায় ${bn(grams(vori), lang)} গ্রাম (১ ভরি = ১৬ আনা = ৯৬ রতি = ১১.৬৬৪ গ্রাম)`, `About ${grams(vori)} g (1 vori = 16 ana = 96 rati = 11.664 g)`)}</p>}
    </div>
  );
}

/**
 * Today's gold and silver price per vori, set by hand from the jewellers' announced price, and the
 * day it was set. A week old, it asks for today's. `urge` when something is valued at it.
 */
export default function MetalRatesCard({ rates, ratesOn, today, urge }: { rates: MetalRates; ratesOn: string | null; today: string; urge: boolean }) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const set = METALS.filter((m) => rates[m]);
  const old = set.length > 0 && stale(ratesOn, today);

  return (
    <section className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-3.5" aria-label={t("সোনা-রুপার আজকের দর", "Today's gold and silver price")}>
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700" aria-hidden="true">
          <Coins className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">{t("সোনা-রুপার দর (প্রতি ভরি)", "Gold and silver (a vori)")}</p>
          <p className="text-[11px] text-slate-500">
            {set.length === 0
              ? t("দর দিলে ওজনে লেখা সোনার দাম নিজে থেকে হবে", "Set them and gold written by weight is valued for you")
              : t(`${shortDate(ratesOn ?? today, lang)}-এর দর`, `Rates of ${shortDate(ratesOn ?? today, lang)}`)}
          </p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className={`min-h-10 shrink-0 rounded-full px-3.5 text-xs font-bold ${set.length === 0 && urge ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"}`}>
          {set.length === 0 ? t("দর দিন", "Set") : t("বদলান", "Change")}
        </button>
      </div>
      {set.length > 0 && (
        <dl className="mt-2.5 grid grid-cols-3 gap-1.5 text-[11px]">
          {set.map((m) => (
            <div key={m} className="rounded-xl bg-slate-50 px-2 py-1.5">
              <dt className="text-slate-500">{metalName(m, t)}</dt>
              <dd className="font-num font-bold text-slate-900">{money(rates[m]!)}</dd>
            </div>
          ))}
        </dl>
      )}
      {old && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t("দর এক সপ্তাহের বেশি পুরনো: আজকেরটা দিন", "These are over a week old: set today's")}
        </p>
      )}
      {open && <RatesSheet rates={rates} onClose={() => setOpen(false)} />}
    </section>
  );
}

function RatesSheet({ rates, onClose }: { rates: MetalRates; onClose: () => void }) {
  const t = useT();
  const { toast } = useAppUI();
  const [v, setV] = useState<Record<Metal, string>>(() => Object.fromEntries(METALS.map((m) => [m, rates[m] ? String(rates[m]) : ""])) as Record<Metal, string>);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";

  return (
    <Sheet title={t("আজকের দর, প্রতি ভরি", "Today's price, a vori")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const out: Record<string, number | null> = {};
          for (const m of METALS) {
            const n = v[m].trim() === "" ? null : parseAmountInput(v[m]);
            if (n !== null && !(n > 0)) return setError(t("দরগুলো ঠিক নয়।", "Check the prices."));
            out[m] = n;
          }
          setError("");
          start(async () => {
            const res = await runOrKeep("saveMetalRates", [out], t, { done: t("আজকের দর রাখা হলো", "Today's rates kept"), label: t("সোনা-রুপার দর", "Gold and silver rates") });
            if (res.ok) {
              onClose();
              toast(res.message);
            } else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div className="grid grid-cols-2 gap-2.5">
          {METALS.map((m) => (
            <div key={m} className={box}>
              <label htmlFor={`rate-${m}`} className="text-xs text-muted">
                {metalName(m, t)} (৳)
              </label>
              <LineInput id={`rate-${m}`} inputMode="decimal" value={v[m]} onChange={(e) => setV((all) => ({ ...all, [m]: e.target.value }))} placeholder="0" className="w-full min-w-0 bg-transparent font-semibold outline-none" />
            </div>
          ))}
        </div>
        <p className="px-1 text-[11px] leading-relaxed text-slate-500">
          {t(
            "জুয়েলার্স সমিতির ঘোষিত আজকের দর বা দোকানের দর লিখুন। যেটা জানা নেই, খালি রাখুন।",
            "Use the price the jewellers' association announced today, or your shop's. Leave out any you don't know.",
          )}
        </p>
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
