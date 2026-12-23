"use client";

import { ArrowLeft, Check, Hourglass, Info, PiggyBank, Plus, ShoppingBag, Target, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import { focusOnOpen } from "@/lib/focus";
import { bn, money, shortDate } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import { runOrKeep } from "@/lib/offline-run";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { applyWishes } from "@/lib/waiting-apply";
import { addDays, MORE_DAYS, suggestWait, WAITS, wishOrder, wishTotals, wishView, type Wish, type WishState } from "@/lib/wishlist";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

/** Things wanted, each waiting a few days before it is bought; then: still want it? */
function WishlistView({ wishes, today, missing }: { wishes: Wish[]; today: string; missing: boolean }) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm, copyEntry } = useAppUI();
  const [editing, setEditing] = useState<Wish | "new" | null>(null);
  const [showDone, setShowDone] = useState(false);

  const list = wishOrder(wishes);
  const views = new Map(list.map((w) => [w.id, wishView(w, today)]));
  const ready = list.filter((w) => views.get(w.id)!.ready);
  const waiting = list.filter((w) => w.state === "waiting" && !views.get(w.id)!.ready);
  const done = list.filter((w) => w.state !== "waiting");
  const year = today.slice(0, 4);
  const sums = wishTotals(wishes, year);

  async function decide(w: Wish, state: WishState) {
    if (state === "bought") {
      await runOrKeep("decideWish", [w.id, "bought"], t, { label: t(`কেনা হলো · ${w.name}`, `Bought · ${w.name}`) });
      // The expense itself is written in the usual sheet, filled in from the wish.
      copyEntry({ id: "", kind: "expense", amount: w.amount, category: "কেনাকাটা", sub: null, wallet: "cash", date: today, note: w.name });
      return;
    }
    if (state === "skipped") {
      const res = await runOrKeep("decideWish", [w.id, "skipped"], t, { label: t(`লাগবে না · ${w.name}`, `Not needed · ${w.name}`) });
      if (res.ok) haptic("success");
      toast(res.ok ? t(`দারুণ! ${money(w.amount)} বাঁচল`, `Nice! ${money(w.amount)} kept`) : res.message);
      return;
    }
    if (state === "saving") {
      const goal = await runOrKeep("saveGoal", [{ name: w.name.slice(0, 40), target: w.amount, deadline: "", color: "" }], t, {
        label: t(`লক্ষ্য · ${w.name}`, `Goal · ${w.name}`),
        amount: w.amount,
        done: t("লক্ষ্য বানানো হলো", "Goal made"),
      });
      if (!goal.ok) return toast(goal.message);
      await runOrKeep("decideWish", [w.id, "saving"], t, { label: t(`জমিয়ে কিনবেন · ${w.name}`, `Saving up · ${w.name}`) });
      toast(t("লক্ষ্য বানানো হলো: জমার পাতায় টাকা রাখুন", "Goal made: put money aside on the goals page"));
      return;
    }
    const until = addDays(today, MORE_DAYS);
    const res = await runOrKeep("decideWish", [w.id, "waiting", until], t, { label: t(`আরও ভাববেন · ${w.name}`, `More time · ${w.name}`) });
    toast(res.ok ? t(`${shortDate(until, lang)} পর্যন্ত আবার ভাবুন`, `Think again until ${shortDate(until, lang)}`) : res.message);
  }

  function remove(w: Wish) {
    confirm({
      title: t("মুছে ফেলবেন?", "Delete this?"),
      message: t("তালিকা থেকে বাদ যাবে। না কিনে থাকলে 'লাগবে না' চাপুন, তাতে বাঁচানো টাকায় গোনা হয়।", "It goes off the list. If you're not buying it, 'Not needed' counts it as money kept."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteWish", [w.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`মুছবে · ${w.name}`, `To delete · ${w.name}`) })).message),
    });
  }

  function reopen(w: Wish) {
    confirm({
      title: t("আবার ভাবনায় রাখবেন?", "Think about it again?"),
      message: t(`${w.name} আবার অপেক্ষার তালিকায় যাবে, ${bn(MORE_DAYS, lang)} দিনের জন্য।`, `${w.name} goes back on the list for ${MORE_DAYS} days.`),
      confirmLabel: t("হ্যাঁ", "Yes"),
      onConfirm: async () => toast((await runOrKeep("decideWish", [w.id, "waiting", addDays(today, MORE_DAYS)], t, { label: t(`আবার ভাববেন · ${w.name}`, `Again · ${w.name}`) })).message),
    });
  }

  const DONE: Record<Exclude<WishState, "waiting">, { text: string; tone: string }> = {
    bought: { text: t("কেনা হয়েছে", "Bought"), tone: "text-slate-600" },
    skipped: { text: t("লাগেনি · বাঁচল", "Not needed · kept"), tone: "text-emerald-700" },
    saving: { text: t("জমিয়ে কিনবেন", "Saving up"), tone: "text-sky-700" },
  };

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("ইচ্ছের তালিকা", "Wish list")}</h2>
          <p className="text-xs text-slate-500">{t("কেনার আগে কদিন ভেবে নিন", "Wait a few days before you buy")}</p>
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

      {wishes.length > 0 && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
            <PiggyBank className="h-4 w-4" aria-hidden="true" />
            {t(`${bn(Number(year), lang)} সালে না কিনে বাঁচালেন`, `Kept in ${year} by not buying`)}
          </p>
          <p className="font-num mt-1 text-2xl font-extrabold text-emerald-800">{money(sums.skippedSum)}</p>
          <p className="mt-1 text-[11px] text-emerald-700">
            {[
              t(`${bn(sums.skipped, lang)}টি বাদ`, `${sums.skipped} skipped`),
              t(`${bn(sums.bought, lang)}টি কেনা`, `${sums.bought} bought`),
              sums.waiting > 0 && t(`${bn(sums.waiting, lang)}টি ভাবনায় · ${money(sums.waitingSum)}`, `${sums.waiting} waiting · ${money(sums.waitingSum)}`),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      )}

      {ready.map((w) => (
        <section key={w.id} className="rounded-3xl border border-amber-200 bg-amber-50 p-4" aria-label={w.name}>
          <p className="text-xs font-semibold text-amber-800">{t("অপেক্ষা শেষ: এখনও চাই?", "The wait is over: still want it?")}</p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <p className="min-w-0 truncate text-base font-bold text-slate-900">{w.name}</p>
            <p className="font-num shrink-0 text-sm font-extrabold text-slate-900">{money(w.amount)}</p>
          </div>
          <p className="text-[11px] text-slate-600">
            {t(`${shortDate(w.since, lang)} থেকে ভাবছেন`, `Thinking since ${shortDate(w.since, lang)}`)}
            {w.note ? ` · ${w.note}` : ""}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => decide(w, "skipped")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2 text-xs font-bold text-white">
              <X className="h-4 w-4" aria-hidden="true" />
              {t("লাগবে না", "Not needed")}
            </button>
            <button type="button" onClick={() => decide(w, "bought")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-xs font-bold text-slate-800">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              {t("কিনব, খরচ লিখি", "Buy it, write it")}
            </button>
            <button type="button" onClick={() => decide(w, "saving")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-xs font-bold text-slate-800">
              <Target className="h-4 w-4" aria-hidden="true" />
              {t("জমিয়ে কিনব", "Save up for it")}
            </button>
            <button type="button" onClick={() => decide(w, "waiting")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-xs font-bold text-slate-800">
              <Hourglass className="h-4 w-4" aria-hidden="true" />
              {t(`আরও ${bn(MORE_DAYS, lang)} দিন`, `${MORE_DAYS} more days`)}
            </button>
          </div>
        </section>
      ))}

      {wishes.length === 0 && !missing ? (
        <div className={`${CARD} p-6 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <Hourglass className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-900">{t("তালিকা খালি", "Nothing on the list")}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              "নতুন ফোন, জুতো, গ্যাজেট: কিছু কিনতে ইচ্ছে হলে এখানে দাম দিয়ে লিখে রাখুন, কদিন ভাবুন। সময় শেষে জিজ্ঞেস করবে এখনও লাগবে কিনা। না লাগলে সেই টাকা বাঁচানো হিসেবে গোনা হবে।",
              "A new phone, shoes, a gadget: when you want something, write it here with its price and give it a few days. When the wait is over you'll be asked if you still want it. If not, the money counts as kept.",
            )}
          </p>
        </div>
      ) : (
        waiting.length > 0 && (
          <section>
            <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("ভাবছেন", "Thinking about")}</h3>
            <div className={`${CARD} divide-y divide-slate-100`}>
              {waiting.map((w) => {
                const v = views.get(w.id)!;
                return (
                  <SwipeRow key={w.id} onEdit={() => setEditing(w)} onDelete={() => remove(w)}>
                    <button type="button" onClick={() => setEditing(w)} className="block w-full bg-white px-4 py-3 text-left">
                      <span className="flex items-start gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-slate-900">{w.name}</span>
                          <span className="font-num block text-[11px] text-slate-500">{money(w.amount)}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-xs font-bold text-amber-700">{v.left === 1 ? t("কাল সিদ্ধান্ত", "Decide tomorrow") : t(`আর ${bn(v.left, lang)} দিন`, `${v.left} days left`)}</span>
                          <span className="block text-[10px] text-slate-500">{t(`${shortDate(w.until, lang)} পর্যন্ত`, `to ${shortDate(w.until, lang)}`)}</span>
                        </span>
                      </span>
                      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                        <span className="block h-full rounded-full bg-amber-500" style={{ width: `${Math.round(v.waited * 100)}%` }} />
                      </span>
                    </button>
                  </SwipeRow>
                );
              })}
            </div>
          </section>
        )
      )}

      {done.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone} className="min-h-11 px-1 text-xs font-bold text-slate-500">
            {showDone ? t("সিদ্ধান্ত হওয়াগুলো লুকান", "Hide decided") : t(`সিদ্ধান্ত হয়েছে (${bn(done.length, lang)})`, `Decided (${done.length})`)}
          </button>
          {showDone && (
            <div className={`${CARD} divide-y divide-slate-100`}>
              {done.map((w) => {
                const d = DONE[w.state as Exclude<WishState, "waiting">];
                return (
                  <SwipeRow key={w.id} onDelete={() => remove(w)}>
                    <button type="button" onClick={() => reopen(w)} className="flex w-full items-center gap-3 bg-white px-4 py-3 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{w.name}</span>
                        <span className={`block text-[11px] font-semibold ${d.tone}`}>
                          {d.text}
                          {w.decided ? ` · ${shortDate(w.decided, lang)}` : ""}
                        </span>
                      </span>
                      <span className="font-num shrink-0 text-sm font-bold text-slate-700">{money(w.amount)}</span>
                    </button>
                  </SwipeRow>
                );
              })}
            </div>
          )}
        </section>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "হঠাৎ কেনার ইচ্ছে কদিন পরে প্রায়ই কমে যায়। অপেক্ষা যেদিন শেষ, সে রাতে মনে করিয়ে দেবে (নোটিফিকেশন চালু থাকলে)।",
          "The urge to buy often fades in a few days. You'll get a reminder on the night the wait ends (with notifications on).",
        )}
      </p>

      {editing && (
        <WishSheet
          key={editing === "new" ? "new" : editing.id}
          item={editing === "new" ? null : editing}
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

function WishSheet({ item, today, onClose, onSaved }: { item: Wish | null; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item ? String(item.amount) : "");
  const [note, setNote] = useState(item?.note ?? "");
  // A new one's wait follows the price until a length is picked.
  const [days, setDays] = useState<number | null>(null);
  const [until, setUntil] = useState(item?.until ?? "");
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();
  const price = parseAmountInput(amount) ?? 0;
  const wait = days ?? suggestWait(price);
  const end = item ? until : addDays(today, wait);
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";

  return (
    <Sheet title={item ? t("বদলান", "Edit") : t("কী কিনতে চান?", "What do you want to buy?")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return setError(t("কী কিনতে চান, তা লিখুন।", "Say what you want to buy."));
          if (!(price > 0)) return setError(t("দামটা লিখুন।", "Enter the price."));
          setError("");
          const input = { id: item?.id, name: name.trim(), amount: price, note: note.trim() || null, until: end };
          startSave(async () => {
            const res = await runOrKeep("saveWish", [input], t, {
              done: item ? t("আপডেট হয়েছে", "Updated") : t(`তালিকায় রাখা হলো: ${shortDate(end, lang)} পর্যন্ত ভাবুন`, `Added: think it over until ${shortDate(end, lang)}`),
              label: t(`ইচ্ছে · ${name.trim()}`, `Wish · ${name.trim()}`),
              amount: price,
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div className={box}>
          <label htmlFor="wsName" className="text-xs text-muted">
            {t("জিনিসটা", "The thing")}
          </label>
          <input {...focusOnOpen(!item)} id="wsName" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t("যেমন: নতুন হেডফোন", "e.g. new headphones")} className={input} />
        </div>
        <div className={box}>
          <label htmlFor="wsAmount" className="text-xs text-muted">
            {t("দাম", "Price")}
          </label>
          <input id="wsAmount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={`${input} font-num`} />
        </div>
        {item ? (
          <label htmlFor="wsUntil" className={`${box} relative`}>
            <span className="text-xs text-muted">{t("অপেক্ষা শেষ হবে", "The wait ends")}</span>
            <span className="truncate font-semibold">{shortDate(until, lang)}</span>
            <input id="wsUntil" type="date" value={until} min={item.since} onChange={(e) => e.target.value && setUntil(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
        ) : (
          <div>
            <p className="mb-1 px-1 text-xs text-muted">{t("কত দিন ভাববেন", "How long to think")}</p>
            <div role="radiogroup" aria-label={t("কত দিন ভাববেন", "How long to think")} className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
              {WAITS.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={wait === n}
                  tabIndex={wait === n ? 0 : -1}
                  onClick={() => setDays(n)}
                  className={`min-h-11 rounded-xl px-1 text-xs ${wait === n ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
                >
                  {t(`${bn(n, lang)} দিন`, `${n} days`)}
                </button>
              ))}
            </div>
            <p className="mt-1.5 px-1 text-[11px] text-slate-500">
              {t(`${shortDate(end, lang)} রাতে জিজ্ঞেস করবে। দাম যত বেশি, তত বেশি দিন ভাবার পরামর্শ।`, `You'll be asked on ${shortDate(end, lang)}. The dearer it is, the longer it suggests.`)}
            </p>
          </div>
        )}
        <div className={box}>
          <label htmlFor="wsNote" className="text-xs text-muted">
            {t("নোট (কেন চাই, কোথায় পাওয়া যায়)", "Note (why, where to get it)")}
          </label>
          <input id="wsNote" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className={input} />
        </div>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={saving} className="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-full bg-brand font-bold text-white disabled:opacity-60">
          <Check className="h-4 w-4" aria-hidden="true" />
          {saving ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function WishlistClient(props: import("react").ComponentProps<typeof WishlistView>) {
  useRememberScreen("wishlist", props);
  return <WishlistShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function WishlistRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="wishlist" fallback={children} view={(props: import("react").ComponentProps<typeof WishlistView>) => <WishlistShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function WishlistShown(props: import("react").ComponentProps<typeof WishlistView>) {
  return <WishlistView {...useWaitingItems(props, applyWishes)} />;
}
