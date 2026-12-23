"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowLeft, Coins, HandCoins, Landmark, MapPinned, Package, Pencil, PiggyBank, Plus, Trash2, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { ASSET_KINDS, type AssetKind } from "@/lib/assets";
import { parseAmountInput } from "@/lib/budget";
import { focusOnOpen } from "@/lib/focus";
import { money } from "@/lib/format";
import type { T } from "@/lib/i18n";
import type { WalletTotals } from "@/lib/queries";
import { radioKeys } from "@/lib/radio-keys";
import { WALLETS, walletLabel } from "@/lib/wallets";
import { runOrKeep } from "@/lib/offline-run";
import { useWaitingItems } from "@/components/use-waiting-items";
import { applyWorth } from "@/lib/waiting-apply";
import { depositsTotal, type Deposit } from "@/lib/deposits";
import { metalValue, type Metal, type MetalRates } from "@/lib/gold";
import MetalRatesCard, { metalName, weightText, WeightFields } from "@/components/MetalRates";

export interface Asset {
  id: string;
  name: string;
  kind: AssetKind;
  /** As written; a weighed one shows its value at today's rate instead, when there is one. */
  amount: number;
  /** Gold or silver: the weight in vori and the metal (lib/gold). Optional: a kept screen may lack them. */
  vori?: number | null;
  metal?: Metal | null;
}

/** What an asset is worth now: a weighed one at today's rate for its metal, else as written. */
const valueOf = (a: Asset, rates: MetalRates) => (a.vori && a.metal ? (metalValue(a.vori, a.metal, rates) ?? a.amount) : a.amount);

const KINDS = (t: T): Record<AssetKind, { label: string; icon: LucideIcon; tile: string }> => ({
  savings: { label: t("সঞ্চয়", "Savings"), icon: Landmark, tile: "bg-emerald-50 text-emerald-700" },
  gold: { label: t("সোনা-রুপা", "Gold, silver"), icon: Coins, tile: "bg-amber-50 text-amber-700" },
  property: { label: t("জমি/বাড়ি", "Property"), icon: MapPinned, tile: "bg-indigo-50 text-indigo-600" },
  other: { label: t("অন্যান্য", "Other"), icon: Package, tile: "bg-slate-100 text-slate-600" },
});

/**
 * What the person is worth in all: the money in their wallets, what they own besides (written
 * down here at the value they give it), and what others owe them, less what they owe.
 */
function WorthView({
  assets,
  missing,
  wallets,
  toReceive,
  toPay,
  deposits,
  today,
  rates = {},
  ratesOn = null,
}: {
  assets: Asset[];
  missing: boolean;
  /** What each tracked wallet holds now; empty when none is tracked. */
  wallets: WalletTotals;
  toReceive: number;
  toPay: number;
  /** The savings schemes (/deposits): counted at what they are worth today. */
  deposits: Deposit[];
  today: string;
  /** Today's price of a vori of gold and silver, as last set (lib/gold), and the day it was set. */
  rates?: MetalRates;
  ratesOn?: string | null;
}) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<Asset | "new" | null>(null);
  const kinds = KINDS(t);

  const held = WALLETS.filter((w) => wallets[w.id] !== undefined).map((w) => ({ name: walletLabel(w, lang), amount: wallets[w.id] ?? 0 }));
  const inWallets = held.reduce((s, w) => s + w.amount, 0);
  const owned = assets.reduce((s, a) => s + valueOf(a, rates), 0);
  const weighed = assets.some((a) => a.vori && a.metal);
  const saved = depositsTotal(deposits, today).now;
  const worth = inWallets + owned + saved + toReceive - toPay;

  function remove(a: Asset) {
    confirm({
      title: t("সম্পদটি মুছবেন?", "Delete this asset?"),
      message: t(`"${a.name}" তালিকা থেকে মুছে যাবে।`, `"${a.name}" will be taken off the list.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteAsset", [a.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`মুছবে · ${a.name}`, `To delete · ${a.name}`) })).message),
    });
  }

  const line = (label: string, amount: number, Icon: LucideIcon, tile: string, minus = false) => (
    <div className="flex min-h-12 items-center gap-3 px-3.5 py-2">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tile}`} aria-hidden="true">
        <Icon className="h-4.5 w-4.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{label}</span>
      <span className={`font-num shrink-0 text-sm font-extrabold ${minus ? "text-rose-700" : "text-slate-900"}`}>
        {minus ? "− " : ""}
        {money(amount)}
      </span>
    </div>
  );

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">{t("মোট সম্পদ", "Net worth")}</h2>
        <button type="button" onClick={() => setEditing("new")} className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("সম্পদ যোগ", "Add asset")}
        </button>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <p className="text-xs text-slate-600">{t("সব মিলিয়ে আপনার আছে", "In all you have")}</p>
        <p className={`font-num text-3xl font-extrabold ${worth < 0 ? "text-rose-700" : "text-emerald-800"}`}>
          {worth < 0 ? "− " : ""}
          {money(Math.abs(worth))}
        </p>
      </div>

      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
        {line(t("ওয়ালেটে আছে", "In wallets"), inWallets, Wallet, "bg-teal-50 text-teal-600")}
        {line(t("সম্পদ", "Assets"), owned, Landmark, "bg-emerald-50 text-emerald-700")}
        <Link href="/deposits" className="block">
          {line(t("DPS, FDR, সঞ্চয়পত্র", "DPS, FDR, savings certificates"), saved, PiggyBank, "bg-pink-50 text-pink-600")}
        </Link>
        {line(t("মানুষের কাছে পাবো", "Owed to me"), toReceive, HandCoins, "bg-emerald-50 text-emerald-700")}
        {line(t("মানুষকে দেবো", "I owe"), toPay, HandCoins, "bg-rose-50 text-rose-700", true)}
      </div>
      {held.length === 0 && (
        <p className="px-1 text-xs text-slate-500">
          {t("ওয়ালেটের টাকা ধরতে ব্যালেন্স পাতায় ওয়ালেটের অঙ্ক বসান।", "To count wallet money, set your wallets' amounts on the Balance page.")}{" "}
          <Link href="/balance" className="font-bold text-emerald-700 underline">
            {t("ব্যালেন্স", "Balance")}
          </Link>
        </p>
      )}

      {/* Today's gold and silver price, which every weighed asset is valued at. */}
      <MetalRatesCard rates={rates} ratesOn={ratesOn} today={today} urge={weighed} />

      <section aria-label={t("আপনার সম্পদ", "Your assets")} className="space-y-2">
        <h3 className="px-1 text-xs font-bold text-slate-600">{t("আপনার সম্পদ", "Your assets")}</h3>
        {assets.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/70 bg-white p-6 text-center text-xs text-slate-500">
            {t("সোনা, জমি বা অন্য কিছু থাকলে এখানে লিখে রাখুন। DPS, FDR আর সঞ্চয়পত্র রাখুন ", "Write down gold, land or anything else here. Keep a DPS, an FDR or savings certificates in ")}
            <Link href="/deposits" className="font-bold text-emerald-700 underline">
              {t("সঞ্চয় হিসাবে", "Savings schemes")}
            </Link>
            {t("।", ".")}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
            {assets.map((a) => {
              const k = kinds[a.kind] ?? kinds.other;
              return (
                <SwipeRow key={a.id} onEdit={() => setEditing(a)} onDelete={() => remove(a)}>
                  <div className="flex min-h-14 items-center gap-3 bg-white py-2 pl-3.5 pr-1">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${k.tile}`} aria-hidden="true">
                      <k.icon className="h-4.5 w-4.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-slate-900">{a.name}</span>
                      <span className="block truncate text-[11px] text-slate-500">
                        {a.vori && a.metal ? `${weightText(a.vori, lang)} · ${metalName(a.metal, t)}` : k.label}
                      </span>
                    </span>
                    <span className="font-num shrink-0 text-sm font-extrabold text-slate-900">{money(valueOf(a, rates))}</span>
                    <button type="button" onClick={() => setEditing(a)} aria-label={t(`${a.name} এডিট`, `Edit ${a.name}`)} className="flex h-11 w-9 shrink-0 items-center justify-center text-slate-500">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => remove(a)} aria-label={t(`${a.name} মুছুন`, `Delete ${a.name}`)} className="flex h-11 w-9 shrink-0 items-center justify-center text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </SwipeRow>
              );
            })}
          </div>
        )}
      </section>

      {editing && (
        <AssetSheet
          key={editing === "new" ? "new" : editing.id}
          asset={editing === "new" ? null : editing}
          rates={rates}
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

function AssetSheet({ asset, rates, onClose, onSaved }: { asset: Asset | null; rates: MetalRates; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const kinds = KINDS(t);
  const [name, setName] = useState(asset?.name ?? "");
  const [kind, setKind] = useState<AssetKind>(asset?.kind ?? "savings");
  const [amount, setAmount] = useState(asset ? String(asset.amount) : "");
  // Gold and silver by weight: valued at today's rate for the metal, when one is set.
  const [metal, setMetal] = useState<Metal>(asset?.metal ?? "22");
  const [vori, setVori] = useState<number>(asset?.vori ?? 0);
  const gold = kind === "gold";
  const atRate = gold && vori > 0 ? metalValue(vori, metal, rates) : null;
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";

  return (
    <Sheet title={asset ? t("সম্পদ এডিট", "Edit asset") : t("নতুন সম্পদ", "New asset")} onClose={onClose} tall={false}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const value = atRate ?? parseAmountInput(amount);
          if (!name.trim()) return setError(t("সম্পদের নাম দিন।", "Name the asset."));
          if (value === null || !Number.isFinite(value) || value < 0) return setError(t("এখনকার দাম দিন।", "Enter what it is worth now."));
          const weight = gold && vori > 0 ? { vori, metal } : { vori: null, metal: null };
          start(async () => {
            const res = await runOrKeep("saveAsset", [{ id: asset?.id, name, kind, amount: value, ...weight }], t, {
              label: asset ? t(`সম্পদ বদল · ${name}`, `Asset change · ${name}`) : t(`নতুন সম্পদ · ${name}`, `New asset · ${name}`),
              amount: value,
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div role="radiogroup" aria-label={t("ধরন", "Kind")} className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
          {ASSET_KINDS.map((k) => (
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
          <label htmlFor="assetName" className="text-xs text-muted">
            {t("নাম", "Name")}
          </label>
          <input {...focusOnOpen(!asset)} id="assetName" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t("যেমন: সঞ্চয়পত্র, DPS", "e.g. Savings certificate, DPS")} className="w-full min-w-0 bg-transparent font-semibold outline-none" />
        </div>
        {gold && <WeightFields metal={metal} onMetal={setMetal} vori={vori} onVori={setVori} />}
        {atRate !== null ? (
          <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">
            {t(`আজকের দরে ${money(atRate)}`, `${money(atRate)} at today's rate`)} · {weightText(vori, lang)}
          </p>
        ) : (
          <div className={box}>
            <label htmlFor="assetAmount" className="text-xs text-muted">
              {gold && vori > 0 ? t(`এখনকার দাম (৳): ${metalName(metal, t)}-এর দর দেওয়া নেই`, `Worth now (৳): no rate for ${metalName(metal, t)}`) : t("এখনকার দাম (৳)", "Worth now (৳)")}
            </label>
            <input id="assetAmount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="w-full min-w-0 bg-transparent font-semibold outline-none" />
          </div>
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
export default function WorthClient(props: import("react").ComponentProps<typeof WorthView>) {
  useRememberScreen("worth", props);
  return <WorthShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function WorthRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="worth" fallback={children} view={(props: import("react").ComponentProps<typeof WorthView>) => <WorthShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function WorthShown(props: import("react").ComponentProps<typeof WorthView>) {
  return <WorthView {...useWaitingItems(props, applyWorth)} />;
}
