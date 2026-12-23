"use client";

import { ArrowLeft, Info, Plus, Receipt, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import { focusOnOpen } from "@/lib/focus";
import { bn, money, shortDate } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { runOrKeep } from "@/lib/offline-run";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { applyWarranties } from "@/lib/waiting-apply";
import { LENGTHS, MAX_MONTHS, warrantyOrder, warrantyView, type Warranty, type WarrantyState } from "@/lib/warranty";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

/** What an add sheet opened from an entry starts with (Home's row menu → /warranty?…). */
export interface WarrantyPrefill {
  name: string;
  bought: string;
  amount: number | null;
  tx: string | null;
}

/** "১ বছর", "৬ মাস", "২ বছর ৬ মাস". */
function lengthText(months: number, lang: Lang) {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (lang === "en") return [y && `${y} ${y === 1 ? "year" : "years"}`, m && `${m} ${m === 1 ? "month" : "months"}`].filter(Boolean).join(" ");
  return [y && `${bn(y, lang)} বছর`, m && `${bn(m, lang)} মাস`].filter(Boolean).join(" ");
}

const TONE: Record<WarrantyState, { bar: string; text: string }> = {
  active: { bar: "bg-emerald-500", text: "text-emerald-700" },
  soon: { bar: "bg-amber-500", text: "text-amber-700" },
  ended: { bar: "bg-slate-300", text: "text-slate-500" },
};

/** Things bought with a warranty: how long each has left, ending soonest first. */
function WarrantyView({ warranties, today, missing, prefill }: { warranties: Warranty[]; today: string; missing: boolean; prefill?: WarrantyPrefill | null }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<Warranty | "new" | null>(prefill ? "new" : null);
  const [from, setFrom] = useState<WarrantyPrefill | null>(prefill ?? null);
  const [showEnded, setShowEnded] = useState(false);

  const list = warrantyOrder(warranties, today);
  const views = new Map(list.map((w) => [w.id, warrantyView(w, today)]));
  const live = list.filter((w) => views.get(w.id)!.state !== "ended");
  const ended = list.filter((w) => views.get(w.id)!.state === "ended");
  const soon = live.filter((w) => views.get(w.id)!.state === "soon").length;
  const covered = live.reduce((a, w) => a + (w.amount ?? 0), 0);

  function close() {
    setEditing(null);
    // Opened from an entry: the address loses what it was handed, so a refresh doesn't open it again.
    if (from) {
      setFrom(null);
      router.replace("/warranty", { scroll: false });
    }
  }

  function remove(w: Warranty) {
    confirm({
      title: t("মুছে ফেলবেন?", "Delete this?"),
      message: t("এই জিনিসের ওয়ারেন্টির হিসাব আর থাকবে না।", "This warranty won't be kept any more."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteWarranty", [w.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`ওয়ারেন্টি মুছবে · ${w.name}`, `To delete · ${w.name}`) })).message),
    });
  }

  const row = (w: Warranty) => {
    const v = views.get(w.id)!;
    const tone = TONE[v.state];
    return (
      <SwipeRow key={w.id} onEdit={() => setEditing(w)} onDelete={() => remove(w)}>
        <button type="button" onClick={() => setEditing(w)} className="block w-full bg-white px-4 py-3 text-left">
          <span className="flex items-start gap-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-900">{w.name}</span>
              <span className="block truncate text-[11px] text-slate-500">
                {[w.seller, t(`কেনা ${shortDate(w.bought, lang)}`, `bought ${shortDate(w.bought, lang)}`), lengthText(w.months, lang)].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className={`block text-xs font-bold ${tone.text}`}>
                {v.state === "ended" ? t("শেষ হয়েছে", "Ended") : v.left === 1 ? t("আজ শেষ দিন", "Last day today") : t(`আর ${bn(v.left, lang)} দিন`, `${v.left} days left`)}
              </span>
              <span className="block text-[10px] text-slate-500">{t(`${shortDate(v.end, lang)} পর্যন্ত`, `to ${shortDate(v.end, lang)}`)}</span>
            </span>
          </span>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <span className={`block h-full rounded-full ${tone.bar}`} style={{ width: `${Math.round(v.used * 100)}%` }} />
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
          <h2 className="text-lg font-bold text-slate-900">{t("ওয়ারেন্টি", "Warranties")}</h2>
          <p className="text-xs text-slate-500">{t("কোন জিনিসের ওয়ারেন্টি কবে শেষ", "When each warranty runs out")}</p>
        </div>
        <button type="button" onClick={() => setEditing("new")} disabled={missing} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-50">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("যোগ করুন", "Add")}
        </button>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {live.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-500">{t("চালু", "Covered")}</p>
            <p className="text-lg font-extrabold text-slate-900">{bn(live.length, lang)}</p>
          </div>
          <div className={`rounded-2xl border p-3 ${soon ? "border-amber-200 bg-amber-50" : "card-shadow border-slate-900/6 bg-white"}`}>
            <p className={`text-[11px] font-semibold ${soon ? "text-amber-800" : "text-slate-500"}`}>{t("৩০ দিনে শেষ", "End in 30 days")}</p>
            <p className={`text-lg font-extrabold ${soon ? "text-amber-800" : "text-slate-900"}`}>{bn(soon, lang)}</p>
          </div>
          <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-500">{t("দাম মিলিয়ে", "Worth")}</p>
            <p className="font-num truncate text-sm font-extrabold text-slate-900">{money(covered)}</p>
          </div>
        </div>
      )}

      {list.length === 0 && !missing ? (
        <div className={`${CARD} p-6 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-900">{t("কোনো ওয়ারেন্টি রাখা নেই", "No warranties kept")}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              "ফোন, ফ্রিজ, টিভি কিনলে কবে কিনলেন আর কত দিনের ওয়ারেন্টি লিখে রাখুন। শেষ হওয়ার এক মাস আগে আর আগের দিন মনে করিয়ে দেবে। হোমে খরচের হিসাবের মেনু থেকেও রাখা যায়।",
              "Bought a phone, a fridge, a TV? Note when, and how long the warranty is. You'll be reminded a month before it ends and the day before. You can also keep one from an expense's menu on Home.",
            )}
          </p>
        </div>
      ) : (
        <>
          {live.length > 0 && <div className={`${CARD} divide-y divide-slate-100`}>{live.map(row)}</div>}
          {ended.length > 0 && (
            <section>
              <button type="button" onClick={() => setShowEnded((s) => !s)} aria-expanded={showEnded} className="min-h-11 px-1 text-xs font-bold text-slate-500">
                {showEnded ? t("শেষ হওয়াগুলো লুকান", "Hide ended") : t(`শেষ হয়েছে (${bn(ended.length, lang)})`, `Ended (${ended.length})`)}
              </button>
              {showEnded && <div className={`${CARD} divide-y divide-slate-100`}>{ended.map(row)}</div>}
            </section>
          )}
        </>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "ওয়ারেন্টি কার্ড আর রসিদ রেখে দিন: দাবি করতে সাধারণত লাগে। খরচের হিসাবে রসিদের ছবি রাখা যায়, সেখান থেকে রাখা ওয়ারেন্টিতে সেটা দেখার পথ থাকে।",
          "Keep the warranty card and the receipt: a claim usually needs them. An expense can keep a photo of its receipt, and a warranty kept from it links there.",
        )}
      </p>

      {editing && (
        <WarrantySheet
          key={editing === "new" ? "new" : editing.id}
          item={editing === "new" ? null : editing}
          prefill={editing === "new" ? from : null}
          today={today}
          onClose={close}
          onSaved={(m) => {
            close();
            toast(m);
          }}
        />
      )}
    </div>
  );
}

function WarrantySheet({ item, prefill, today, onClose, onSaved }: { item: Warranty | null; prefill: WarrantyPrefill | null; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [name, setName] = useState(item?.name ?? prefill?.name ?? "");
  const [bought, setBought] = useState(item?.bought ?? prefill?.bought ?? today);
  const [months, setMonths] = useState(String(item?.months ?? 12));
  const [seller, setSeller] = useState(item?.seller ?? "");
  const [amount, setAmount] = useState(item?.amount != null ? String(item.amount) : prefill?.amount != null ? String(prefill.amount) : "");
  const [note, setNote] = useState(item?.note ?? "");
  const [error, setError] = useState("");
  const [pending, startSave] = useTransition();
  const tx = item?.tx ?? prefill?.tx ?? null;
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";
  const m = Math.trunc(Number(parseAmountInput(months)));

  return (
    <Sheet title={item ? t("ওয়ারেন্টি বদলান", "Edit warranty") : t("ওয়ারেন্টি রাখুন", "Keep a warranty")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return setError(t("জিনিসটার নাম দিন।", "Name the thing."));
          if (!(m >= 1 && m <= MAX_MONTHS)) return setError(t("ওয়ারেন্টি কত মাসের, তা দিন।", "Enter the warranty in months."));
          const price = amount.trim() === "" ? null : parseAmountInput(amount);
          if (price !== null && !(price >= 0)) return setError(t("দামটা ঠিক নয়।", "Check the price."));
          setError("");
          const input = { id: item?.id, name: name.trim(), bought, months: m, seller: seller.trim() || null, amount: price, note: note.trim() || null, tx };
          startSave(async () => {
            const res = await runOrKeep("saveWarranty", [input], t, {
              done: item ? t("আপডেট হয়েছে", "Updated") : t("ওয়ারেন্টি রাখা হলো", "Warranty kept"),
              label: t(`ওয়ারেন্টি · ${name.trim()}`, `Warranty · ${name.trim()}`),
              amount: price ?? undefined,
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div className={box}>
          <label htmlFor="wrName" className="text-xs text-muted">
            {t("কী কিনেছেন", "What was bought")}
          </label>
          <input {...focusOnOpen(!item && !prefill)} id="wrName" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t("যেমন: Samsung ফ্রিজ", "e.g. Samsung fridge")} className={input} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <label htmlFor="wrDate" className={`${box} relative`}>
            <span className="text-xs text-muted">{t("কেনার তারিখ", "Bought on")}</span>
            <span className="truncate font-semibold">{shortDate(bought, lang)}</span>
            <input id="wrDate" type="date" value={bought} max={today} onChange={(e) => e.target.value && setBought(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
          <div className={box}>
            <label htmlFor="wrAmount" className="text-xs text-muted">
              {t("দাম (না দিলেও চলবে)", "Price (optional)")}
            </label>
            <input id="wrAmount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={input} />
          </div>
        </div>
        <div>
          <p className="mb-1 px-1 text-xs text-muted">{t("ওয়ারেন্টি কত দিনের", "Warranty length")}</p>
          <div role="radiogroup" aria-label={t("ওয়ারেন্টি কত দিনের", "Warranty length")} className="grid grid-cols-5 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
            {LENGTHS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={m === n}
                tabIndex={m === n ? 0 : -1}
                onClick={() => setMonths(String(n))}
                className={`min-h-11 rounded-xl px-1 text-xs ${m === n ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
              >
                {lengthText(n, lang)}
              </button>
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 px-1 text-xs text-slate-600">
            {t("অথবা মাস:", "Or months:")}
            <input inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} aria-label={t("ওয়ারেন্টি কত মাসের", "Warranty in months")} className="font-num min-h-10 w-20 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500" />
          </label>
        </div>
        <div className={box}>
          <label htmlFor="wrSeller" className="text-xs text-muted">
            {t("কোথা থেকে (দোকান, সার্ভিস সেন্টার)", "From (shop, service centre)")}
          </label>
          <input id="wrSeller" value={seller} onChange={(e) => setSeller(e.target.value)} maxLength={60} className={input} />
        </div>
        <div className={box}>
          <label htmlFor="wrNote" className="text-xs text-muted">
            {t("নোট (সিরিয়াল নম্বর, কার্ড কোথায় রাখা)", "Note (serial number, where the card is)")}
          </label>
          <input id="wrNote" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className={input} />
        </div>
        {tx && (
          <Link href={`/entries/edit?id=${tx}`} className="flex min-h-11 items-center gap-2 px-1 text-xs font-semibold text-emerald-700">
            <Receipt className="h-4 w-4" aria-hidden="true" />
            {t("কেনার হিসাব আর রসিদের ছবি দেখুন", "See the purchase and its receipt photo")}
          </Link>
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
export default function WarrantyClient({ prefill, ...props }: import("react").ComponentProps<typeof WarrantyView>) {
  // What an entry handed over is not kept: only the list is.
  useRememberScreen("warranty", props);
  return <WarrantyShown {...props} prefill={prefill} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function WarrantyRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="warranty" fallback={children} view={(props: import("react").ComponentProps<typeof WarrantyView>) => <WarrantyShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function WarrantyShown(props: import("react").ComponentProps<typeof WarrantyView>) {
  return <WarrantyView {...useWaitingItems(props, applyWarranties)} />;
}
