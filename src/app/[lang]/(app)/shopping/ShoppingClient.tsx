"use client";

import { ArrowLeft, CalendarClock, Check, Info, Plus, Share2, ShoppingCart, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import { focusOnOpen } from "@/lib/focus";
import { bn, money, shortDate } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import type { Lang, T } from "@/lib/i18n";
import { enqueue } from "@/lib/offline-queue";
import { runOrKeep } from "@/lib/offline-run";
import { unitLabel } from "@/lib/prices";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { shareText } from "@/lib/share";
import { estimate, listEstimate, listText, parseItem, suggestions, type ShoppingItem, type UnitPrice } from "@/lib/shopping";
import { applyShopping } from "@/lib/waiting-apply";
import { noteKey } from "@/lib/repeats";
import type { Restock } from "@/lib/restock";
import { WALLETS, walletLabel, type WalletId } from "@/lib/wallets";
import type { EntryInput } from "../entry-actions";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";
/** The category an expense written from the list goes in. */
const GROCERIES = "বাজার";

/** "৫ কেজি", "2 hali". */
const qtyOf = (i: Pick<ShoppingItem, "qty" | "unit">, t: T, lang: Lang) => (i.qty !== null && i.unit ? `${bn(i.qty, lang)} ${unitLabel(i.unit, t)}` : "");
/** The item as one line again, as it would be typed: "চাল ৫ কেজি". */
const lineOf = (i: ShoppingItem, t: T, lang: Lang) => [i.name, qtyOf(i, t, lang)].filter(Boolean).join(" ");

/**
 * The shopping list: things to buy, written as said ("চাল ৫ কেজি"), with what they should cost
 * from the price book. A thing ticked off can be written as an expense (in বাজার, noted in the
 * price book) with what was paid, or just ticked.
 */
function ShoppingView({ items, prices, restock = [], today, missing }: { items: ShoppingItem[]; prices: UnitPrice[]; restock?: Restock[]; today: string; missing: boolean }) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [text, setText] = useState("");
  const [buying, setBuying] = useState<ShoppingItem | null>(null);
  const [editing, setEditing] = useState<ShoppingItem | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const left = items.filter((i) => !i.done);
  const bought = items.filter((i) => i.done);
  const sum = listEstimate(items, prices);
  const offer = suggestions(prices, items);
  const spent = bought.reduce((s, i) => s + (i.amount ?? 0), 0);
  const listed = new Set(left.map((i) => noteKey(i.name)));

  async function addRestock(r: Restock) {
    const res = await runOrKeep("saveShoppingItem", [{ name: r.name, qty: r.qty, unit: r.unit }], t, { done: "", label: t(`তালিকায় · ${r.name}`, `List · ${r.name}`) });
    toast(res.ok ? t(`"${r.name}" তালিকায় রাখা হলো`, `"${r.name}" added to the list`) : res.message);
  }

  const when = (r: Restock) =>
    r.left < 0
      ? t(`${bn(-r.left, lang)} দিন পেরিয়েছে`, `${-r.left} days past`)
      : r.left === 0
        ? t("আজ লাগবে", "Needed today")
        : r.left === 1
          ? t("কাল লাগবে", "Needed tomorrow")
          : t(`${bn(r.left, lang)} দিন পরে`, `In ${r.left} days`);

  async function add(line: string) {
    const p = parseItem(line);
    if (!p.name) return;
    const res = await runOrKeep("saveShoppingItem", [{ name: p.name, qty: p.qty, unit: p.unit }], t, { done: "", label: t(`তালিকায় · ${p.name}`, `List · ${p.name}`) });
    if (!res.ok) toast(res.message);
  }

  function remove(i: ShoppingItem) {
    void runOrKeep("deleteShoppingItem", [i.id], t, { done: "", label: t(`তালিকা থেকে মুছবে · ${i.name}`, `Off the list · ${i.name}`) }).then((res) => {
      if (res.ok) {
        haptic("delete");
        toast(t(`"${i.name}" মুছে ফেলা হয়েছে`, `"${i.name}" removed`));
      } else toast(res.message);
    });
  }

  function putBack(i: ShoppingItem) {
    const go = () => void runOrKeep("setBought", [i.id, false, null, null], t, { done: "", label: t(`আবার তালিকায় · ${i.name}`, `Back on the list · ${i.name}`) });
    if (!i.tx) return go();
    confirm({
      title: t("আবার তালিকায় রাখবেন?", "Put it back on the list?"),
      message: t("এর জন্য লেখা খরচটা থেকে যাবে। মুছতে চাইলে হোম থেকে খরচটা মুছুন।", "The expense written for it stays. To remove it, delete it from Home."),
      confirmLabel: t("হ্যাঁ, রাখুন", "Yes, put it back"),
      onConfirm: go,
    });
  }

  function clear() {
    confirm({
      title: t("কেনা জিনিসগুলো সরাবেন?", "Clear the bought things?"),
      message: t("তালিকা থেকে সরে যাবে; লেখা খরচগুলো থেকে যাবে।", "They leave the list; the expenses written for them stay."),
      confirmLabel: t("হ্যাঁ, সরান", "Yes, clear"),
      onConfirm: async () => toast((await runOrKeep("clearBought", [bought.map((i) => i.id)], t, { done: t("কেনা জিনিসগুলো সরানো হলো", "Bought items cleared"), label: t("কেনা জিনিস সরাবে", "Clear bought items") })).message),
    });
  }

  async function share() {
    const res = await shareText(listText(items, t("বাজারের তালিকা:", "Shopping list:"), (i) => qtyOf(i, t, lang)), t("বাজারের তালিকা", "Shopping list"));
    if (res === "copied") toast(t("তালিকা কপি হয়েছে", "List copied"));
    else if (res === "failed") toast(t("পাঠানো গেল না", "Couldn't share"));
  }

  const row = (i: ShoppingItem) => {
    const e = i.done ? null : estimate(i, prices);
    const q = qtyOf(i, t, lang);
    return (
      <SwipeRow key={i.id} onEdit={i.done ? undefined : () => setEditing(i)} onDelete={() => remove(i)}>
        <div className="flex items-center gap-3 bg-white px-4 py-2.5">
          <button
            type="button"
            onClick={() => (i.done ? putBack(i) : setBuying(i))}
            aria-label={i.done ? t(`${i.name}: আবার তালিকায়`, `${i.name}: back on the list`) : t(`${i.name}: কেনা হয়েছে`, `${i.name}: bought`)}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${i.done ? "" : "-ml-1.5"}`}
          >
            <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${i.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-transparent"}`}>
              <Check className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>
          <button type="button" onClick={() => (i.done ? putBack(i) : setEditing(i))} className="min-w-0 flex-1 text-left">
            <span className={`block truncate text-sm font-semibold ${i.done ? "text-slate-400 line-through" : "text-slate-900"}`}>{i.name}</span>
            {(q || i.tx) && (
              <span className="block truncate text-[11px] text-slate-500">
                {q}
                {i.tx ? `${q ? " · " : ""}${t("খরচে লেখা হয়েছে", "Written as an expense")}` : ""}
              </span>
            )}
          </button>
          {i.done ? (
            i.amount !== null && <span className="font-num shrink-0 text-sm font-bold text-slate-500">{money(i.amount)}</span>
          ) : (
            e !== null && (
              <span className="shrink-0 text-right">
                <span className="font-num block text-sm font-bold text-slate-700">~{money(e)}</span>
                <span className="block text-[10px] text-slate-400">{t("আগের দামে", "last price")}</span>
              </span>
            )
          )}
        </div>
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
          <h2 className="text-lg font-bold text-slate-900">{t("বাজারের তালিকা", "Shopping list")}</h2>
          <p className="text-xs text-slate-500">
            {left.length
              ? t(`${bn(left.length, lang)}টি কেনা বাকি`, `${left.length} to buy`)
              : t("কী কিনবেন, লিখে রাখুন", "Write down what to buy")}
          </p>
        </div>
        {left.length > 0 && (
          <button type="button" onClick={share} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700">
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t("পাঠান", "Share")}
          </button>
        )}
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {restock.length > 0 && (
        <section className="overflow-hidden rounded-3xl border border-sky-200 bg-sky-50" aria-labelledby="restockTitle">
          <h3 id="restockTitle" className="flex items-center gap-1.5 px-4 pb-1 pt-3 text-xs font-bold text-sky-800">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            {t("শীঘ্রই লাগবে", "Needed soon")}
          </h3>
          <ul className="divide-y divide-slate-100">
            {restock.map((r) => {
              const on = listed.has(noteKey(r.name));
              return (
                <li key={r.key} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-900">{r.name}</span>
                    <span className="block truncate text-[11px] text-slate-600">
                      {t(`সাধারণত ${bn(r.every, lang)} দিন পর পর · শেষ ${shortDate(r.last, lang)} · `, `Every ${r.every} days or so · last ${shortDate(r.last, lang)} · `)}
                      <span className="font-num">{money(r.amount)}</span>
                    </span>
                    <span className={`block text-[11px] font-bold ${r.left < 0 ? "text-rose-600" : "text-sky-800"}`}>{when(r)}</span>
                  </span>
                  {on ? (
                    <span className="shrink-0 text-[11px] font-semibold text-slate-500">{t("তালিকায় আছে", "On the list")}</span>
                  ) : (
                    <button type="button" onClick={() => void addRestock(r)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-white px-3 text-xs font-bold text-sky-800">
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("তালিকায়", "To list")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const line = text.trim();
          if (!line) return;
          setText("");
          void add(line);
          field.current?.focus();
        }}
        className="flex gap-2"
      >
        <label htmlFor="shopAdd" className="sr-only">
          {t("কী কিনবেন", "What to buy")}
        </label>
        <input
          ref={field}
          id="shopAdd"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60}
          enterKeyHint="done"
          placeholder={t("যেমন: চাল ৫ কেজি", "e.g. rice 5 kg")}
          className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-card px-4 text-sm font-semibold outline-none focus:border-brand"
        />
        <button type="submit" aria-label={t("তালিকায় যোগ করুন", "Add to the list")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>

      {offer.length > 0 && (
        <div className="-mt-1 flex flex-wrap gap-1.5" aria-label={t("আগে কেনা জিনিস", "Bought before")}>
          {offer.map((name) => (
            <button key={name} type="button" onClick={() => void add(name)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-slate-100 px-3 text-xs font-semibold text-slate-700">
              <Plus className="h-3 w-3" aria-hidden="true" />
              {name}
            </button>
          ))}
        </div>
      )}

      {left.length > 0 ? (
        <section className={CARD}>
          {sum.total > 0 && (
            <p className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500">
              <span>
                {t("আনুমানিক মোট", "Estimate")}
                {sum.unknown > 0 && t(` (${bn(sum.unknown, lang)}টির দাম জানা নেই)`, ` (${sum.unknown} without a price)`)}
              </span>
              <span className="font-num text-sm font-extrabold text-slate-900">~{money(sum.total)}</span>
            </p>
          )}
          <div className="divide-y divide-slate-100">{left.map(row)}</div>
        </section>
      ) : (
        !missing && (
          <div className={`${CARD} p-6 text-center`}>
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-50 text-lime-700">
              <ShoppingCart className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-slate-900">{bought.length ? t("সব কেনা হয়ে গেছে!", "All bought!") : t("তালিকা খালি", "The list is empty")}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {t(
                "যেমন বলেন তেমন লিখুন: \"চাল ৫ কেজি\", \"২ হালি ডিম\"। আগে কেনা থাকলে আনুমানিক দাম দেখাবে; কেনার পর টিক দিলে খরচ হিসেবে লেখা যায়।",
                "Write it as you'd say it: \"rice 5 kg\", \"2 hali eggs\". Things bought before show an estimate; tick one off to write it as an expense.",
              )}
            </p>
          </div>
        )
      )}

      {bought.length > 0 && (
        <section>
          <div className="flex items-center justify-between px-1 pb-2">
            <h3 className="text-xs font-bold text-slate-500">
              {t(`কেনা হয়েছে (${bn(bought.length, lang)})`, `Bought (${bought.length})`)}
              {spent > 0 && <span className="font-num"> · {money(spent)}</span>}
            </h3>
            <button type="button" onClick={clear} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-rose-600">
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("সরান", "Clear")}
            </button>
          </div>
          <div className={`${CARD} divide-y divide-slate-100`}>{bought.map(row)}</div>
        </section>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "আনুমানিক দাম আসে বাজারদরের খাতা থেকে: আগে যে দামে কিনেছিলেন। দাম দিয়ে টিক দিলে খরচটা \"বাজার\" খাতে লেখা হয়, আর দামটা খাতায় ওঠে।",
          "Estimates come from the price book: what you paid last time. Ticked with a price, the expense goes in Groceries and the price into the book.",
        )}
      </p>

      {buying && (
        <BuySheet
          key={buying.id}
          item={buying}
          guess={estimate(buying, prices)}
          today={today}
          onClose={() => setBuying(null)}
          onDone={(m) => {
            setBuying(null);
            toast(m);
          }}
        />
      )}
      {editing && (
        <EditSheet
          key={editing.id}
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** Ticking a thing off: with what was paid, written as an expense, or just ticked. */
function BuySheet({ item, guess, today, onClose, onDone }: { item: ShoppingItem; guess: number | null; today: string; onClose: () => void; onDone: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [amount, setAmount] = useState("");
  const [wallet, setWallet] = useState<WalletId>("cash");
  const [error, setError] = useState("");
  const q = qtyOf(item, t, lang);

  async function tick(paid: number | null) {
    let tx: string | null = null;
    if (paid !== null) {
      tx = crypto.randomUUID();
      // Saved as any new expense is: at once on the screens, sent a moment later (or once back
      // online), its id made here so the tick below can name it.
      const input: EntryInput = {
        mode: "expense",
        amount: paid,
        date: today,
        note: lineOf(item, t, lang),
        category: GROCERIES,
        sub: null,
        wallet,
        ...(item.qty !== null && item.unit ? { item: item.name, qty: item.qty, unit: item.unit } : {}),
      };
      await enqueue({ kind: "entry", input, id: tx, live: navigator.onLine });
    }
    const res = await runOrKeep("setBought", [item.id, true, paid, tx], t, { done: "", label: t(`কেনা · ${item.name}`, `Bought · ${item.name}`), amount: paid ?? undefined });
    if (!res.ok) return setError(res.message);
    haptic("success");
    onDone(paid !== null ? t(`${item.name}: ${money(paid)} খরচ লেখা হলো`, `${item.name}: ${money(paid)} written down`) : t(`${item.name}: কেনা হয়েছে`, `${item.name}: bought`));
  }

  return (
    <Sheet title={t("কেনা হয়েছে", "Bought")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const paid = parseAmountInput(amount);
          if (!(paid && paid > 0 && paid < 1e9)) return setError(t("কত টাকা দিলেন, লিখুন।", "Enter what you paid."));
          setError("");
          void tick(Math.round(paid * 100) / 100);
        }}
        className="space-y-3 px-5 pb-5 pt-4"
      >
        <p className="text-sm font-bold text-slate-900">
          {item.name}
          {q && <span className="font-semibold text-slate-500"> · {q}</span>}
        </p>
        <div className="flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand">
          <label htmlFor="buyAmount" className="text-xs text-muted">
            {t("কত দিলেন (৳)", "Paid (৳)")}
          </label>
          <input
            {...focusOnOpen(true)}
            id="buyAmount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={guess !== null ? String(guess) : "0"}
            className="w-full min-w-0 bg-transparent text-lg font-bold outline-none"
          />
        </div>
        {guess !== null && (
          <button type="button" onClick={() => setAmount(String(guess))} className="-mt-1 text-xs font-semibold text-emerald-700">
            {t(`আগের দামে ~${money(guess)}`, `At the last price ~${money(guess)}`)}
          </button>
        )}
        <div role="radiogroup" aria-label={t("কোথা থেকে দিলেন", "Paid from")} className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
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
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" className="min-h-12 w-full rounded-full bg-brand font-bold text-white">
          {t("খরচ হিসেবে লিখুন", "Write as an expense")}
        </button>
        <button type="button" onClick={() => void tick(null)} className="min-h-11 w-full rounded-full text-sm font-semibold text-slate-600">
          {t("শুধু টিক দিন", "Just tick it")}
        </button>
      </form>
    </Sheet>
  );
}

/** A thing on the list changed, typed as one line again: "চাল ৫ কেজি". */
function EditSheet({ item, onClose, onSaved }: { item: ShoppingItem; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const lang = useLang();
  const [text, setText] = useState(lineOf(item, t, lang));
  const [error, setError] = useState("");
  return (
    <Sheet title={t("জিনিস বদলান", "Change item")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          const p = parseItem(text);
          if (!p.name) return setError(t("কী কিনবেন, লিখুন।", "Write what to buy."));
          const res = await runOrKeep("saveShoppingItem", [{ id: item.id, name: p.name, qty: p.qty, unit: p.unit }], t, { done: "", label: t(`তালিকা বদল · ${p.name}`, `List change · ${p.name}`) });
          if (res.ok) onSaved();
          else setError(res.message);
        }}
        className="space-y-3 px-5 pb-5 pt-4"
      >
        <div className="flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand">
          <label htmlFor="shopEdit" className="text-xs text-muted">
            {t("জিনিস আর পরিমাণ", "Item and quantity")}
          </label>
          <input {...focusOnOpen(true)} id="shopEdit" value={text} onChange={(e) => setText(e.target.value)} maxLength={60} className="w-full min-w-0 bg-transparent font-semibold outline-none" />
        </div>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" className="min-h-12 w-full rounded-full bg-brand font-bold text-white">
          {t("সেভ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function ShoppingClient(props: import("react").ComponentProps<typeof ShoppingView>) {
  useRememberScreen("shopping", props);
  return <ShoppingShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function ShoppingRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="shopping" fallback={children} view={(props: import("react").ComponentProps<typeof ShoppingView>) => <ShoppingShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function ShoppingShown(props: import("react").ComponentProps<typeof ShoppingView>) {
  return <ShoppingView {...useWaitingItems(props, applyShopping)} />;
}
