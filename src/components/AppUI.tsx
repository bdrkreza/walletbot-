"use client";

import LineInput from "@/components/LineInput";
import Suggest from "@/components/Suggest";
import { ArrowDownCircle, ArrowUpCircle, CheckCircle2, ChevronRight, CircleSlash, CloudOff, Luggage, RotateCcw, Store, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { deleteTx, saveEntry, type EntryInput } from "@/app/[lang]/(app)/entry-actions";
import { useCatalog } from "./CatalogProvider";
import { useLang, useT } from "./LangProvider";
import { nameIn } from "@/lib/categories";
import { parseAmountInput } from "@/lib/budget";
import { usualCharge } from "@/lib/charges";
import { bn, dayLabel, isDate, money, todayDhaka } from "@/lib/format";
import { isWallet, WALLETS, walletLabel, type WalletId } from "@/lib/wallets";
import { dequeue, enqueue, keepChange, restoreQueued, updateQueued, type EditableQueued, type QueuedContent, type QueuedItem } from "@/lib/offline-queue";
import { radioKeys } from "@/lib/radio-keys";
import CategoryPicker from "./CategoryPicker";
import ContactButton from "./ContactButton";
import { useIsOffline } from "@/lib/use-offline";
import CatIcon from "./CatIcon";
import { Modal, Sheet } from "./Sheet";
import WalletIcon from "./WalletIcon";
import { focusOnOpen } from "@/lib/focus";
import { haptic } from "@/lib/haptic";
import { useRunningTrip } from "@/lib/running-trip";
import { readRecentShops, rememberShops } from "@/lib/recent-shops";
import { cleanShop, SHOP_MAX } from "@/lib/shops";
import { onTrip, withTag } from "@/lib/trip";

type Mode = "expense" | "income" | "due" | "transfer";

export interface EditableTx {
  id: string;
  kind: "expense" | "income";
  amount: number;
  category: string;
  sub: string | null;
  wallet: WalletId;
  date: string;
  note: string;
  /** An expense's shop (/shops); left out where the screen doesn't know it, so an edit keeps it. */
  shop?: string | null;
  /** When it last changed on the server: lets an edit or delete wait for a connection. */
  updated?: string;
}

interface Confirm {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
  /** What is being confirmed: a delete (the default) or reopening something. */
  kind?: "delete" | "reopen";
}

/** A button in a toast, such as "ফেরান" after a delete. */
export interface ToastAction {
  label: string;
  run: () => void;
}

interface AppUI {
  /** Opens the "নতুন হিসাব" sheet, or the edit sheet when a transaction is given. */
  openEntry: (mode?: Mode, tx?: EditableTx) => void;
  /** Opens a new entry filled in from an old one and dated today: the same thing bought again. */
  copyEntry: (tx: EditableTx) => void;
  /** Opens the entry sheet on an entry still waiting offline, to change it before it is sent. */
  editQueued: (item: QueuedItem) => void;
  toast: (message: string, action?: ToastAction) => void;
  confirm: (c: Confirm) => void;
}

const Ctx = createContext<AppUI | null>(null);

export function useAppUI() {
  const ui = useContext(Ctx);
  if (!ui) throw new Error("useAppUI outside AppUIProvider");
  return ui;
}

export default function AppUIProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [sheet, setSheet] = useState<{ mode: Mode; tx?: EditableTx; from?: EditableTx; queued?: EditableQueued; key: number } | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; action?: ToastAction; id: number } | null>(null);
  const [ask, setAsk] = useState<Confirm | null>(null);
  const [asking, startAsk] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((message: string, action?: ToastAction) => {
    setToastMsg({ text: message, action, id: Date.now() });
    if (timer.current) clearTimeout(timer.current);
    // Longer messages (budget warnings), and ones with a button to reach, stay up longer.
    timer.current = setTimeout(() => setToastMsg(null), action ? 6000 : message.length > 40 ? 5000 : 2400);
  }, []);

  const ui = useMemo<AppUI>(
    () => ({
      openEntry: (mode = "expense", tx) => setSheet({ mode: tx ? tx.kind : mode, tx, key: Date.now() }),
      copyEntry: (from) => setSheet({ mode: from.kind, from, key: Date.now() }),
      // A waiting delete has nothing to edit: it is taken back from the waiting list instead.
      editQueued: (queued) =>
        (queued.kind === "entry" || queued.kind === "transfer") &&
        setSheet({ mode: queued.kind === "transfer" ? "transfer" : queued.input.mode, queued, key: Date.now() }),
      toast,
      confirm: setAsk,
    }),
    [toast],
  );

  return (
    <Ctx.Provider value={ui}>
      {children}

      {/* The sheet reads the category catalog, which may still be on its way. */}
      <Suspense fallback={null}>
        {sheet && <EntrySheet key={sheet.key} mode={sheet.mode} tx={sheet.tx} from={sheet.from} queued={sheet.queued} onClose={() => setSheet(null)} toast={toast} />}
      </Suspense>

      {ask && (
        <Modal label={ask.title} narrow onClose={() => !asking && setAsk(null)}>
          <div className="text-center">
            <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              {ask.kind === "reopen" ? <RotateCcw className="h-5 w-5" /> : <Trash2 className="h-5 w-5" />}
            </div>
            <h3 className="text-base font-bold text-slate-900">{ask.title}</h3>
            <p className="mb-4 mt-1 text-xs text-slate-500">{ask.message}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAsk(null)}
                disabled={asking}
                className="flex-1 rounded-xl bg-slate-100 py-2.5 text-xs font-bold text-slate-700"
              >
                {t("বাতিল", "Cancel")}
              </button>
              <button
                type="button"
                disabled={asking}
                onClick={() =>
                  startAsk(async () => {
                    try {
                      await ask.onConfirm();
                      haptic(ask.kind === "reopen" ? "success" : "delete");
                    } catch {
                      haptic("error");
                      toast(t("নেট সংযোগ নেই, হয়নি। আবার চেষ্টা করুন।", "No connection, nothing changed. Please try again."));
                    }
                    setAsk(null);
                  })
                }
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {asking ? (ask.kind === "reopen" ? t("হচ্ছে…", "Working…") : t("মুছছি…", "Deleting…")) : ask.confirmLabel}
              </button>
            </div>
          </div>
        </Modal>
      )}

      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none absolute bottom-24 left-1/2 z-60 -translate-x-1/2 transition-all duration-300 ${
          toastMsg ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        }`}
      >
        {toastMsg && (
          <SwipeAway
            key={toastMsg.id}
            onGone={() => {
              if (timer.current) clearTimeout(timer.current);
              setToastMsg(null);
            }}
            className="flex w-max max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-white shadow-lg sm:max-w-88"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{toastMsg.text}</span>
            {toastMsg.action && (
              <button
                type="button"
                onClick={() => {
                  toastMsg.action?.run();
                  setToastMsg(null);
                }}
                className="pointer-events-auto -my-1 shrink-0 rounded-lg px-2 py-1 font-bold text-emerald-300 hover:bg-white/10"
              >
                {toastMsg.action.label}
              </button>
            )}
          </SwipeAway>
        )}
      </div>
    </Ctx.Provider>
  );
}

const MODE_TEXT: Record<Mode, string> = {
  expense: "text-rose-600",
  income: "text-emerald-600",
  due: "text-amber-600",
  transfer: "text-sky-600",
};

function EntrySheet({
  mode: initialMode,
  tx,
  from,
  queued,
  onClose,
  toast,
}: {
  mode: Mode;
  tx?: EditableTx;
  /** An old entry to start a new one from (Add again): its values, but a new entry dated today. */
  from?: EditableTx;
  /** An entry still waiting offline: the sheet then changes it in the queue, not on the server. */
  queued?: EditableQueued;
  onClose: () => void;
  toast: (m: string, action?: ToastAction) => void;
}) {
  const router = useRouter();
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  // A waiting entry's own values, to start from.
  const qe = queued?.kind === "entry" ? queued.input : undefined;
  const qt = queued?.kind === "transfer" ? queued.input : undefined;
  const qWallet = (w: string | undefined) => (isWallet(w) ? w : undefined);
  // The entry being changed, or the one a new entry copies.
  const base = tx ?? from;
  const [mode, setMode] = useState<Mode>(initialMode);
  const [amount, setAmount] = useState(base ? String(base.amount) : queued ? String(queued.input.amount) : "");
  const [category, setCategory] = useState(base?.category ?? qe?.category ?? (initialMode === "income" ? "বেতন" : "খাবার"));
  const [sub, setSub] = useState<string | null>(base?.sub ?? qe?.sub ?? null);
  const [picking, setPicking] = useState(false);
  const [wallet, setWallet] = useState<WalletId>(base?.wallet ?? qWallet(qe?.wallet ?? qt?.from) ?? "cash");
  const [walletOpen, setWalletOpen] = useState(false);
  const [toWallet, setToWallet] = useState<WalletId>(qWallet(qt?.to) ?? "bkash");
  const [toOpen, setToOpen] = useState(false);
  const [fee, setFee] = useState(qt?.fee ? String(qt.fee) : "");
  const [direction, setDirection] = useState<"lent" | "borrowed">(qe?.direction ?? "lent");
  const [person, setPerson] = useState(qe?.person ?? "");
  const [dueOn, setDueOn] = useState(qe?.dueOn ?? "");
  // A due's wallet; "none" for one that never touched a wallet (an old due written down now).
  const [dueWallet, setDueWallet] = useState<WalletId | "none">(qe?.mode === "due" ? (qWallet(qe.wallet) ?? "none") : "cash");
  const [date, setDate] = useState(tx?.date ?? queued?.input.date ?? todayDhaka());
  const [note, setNote] = useState(base?.note ?? queued?.input.note ?? "");
  // Where an expense was bought (/shops). An edit from a screen that doesn't know the entry's shop
  // sends none unless one is typed, so the saved one stays.
  const knownShop = base ? base.shop : qe ? qe.shop : null;
  const [shop, setShop] = useState(knownShop ?? "");
  const [shopTyped, setShopTyped] = useState(false);
  const [shops] = useState(readRecentShops);
  const [error, setErrorText] = useState("");
  /** Shows what went wrong, felt as well as seen. */
  const setError = (message: string) => {
    if (message) haptic("error");
    setErrorText(message);
  };
  const [pending, start] = useTransition();
  const offline = useIsOffline();
  // Travel mode: a new expense from the trip's first day on gets its tag, unless taken off here.
  const trip = useRunningTrip();
  const [offTrip, setOffTrip] = useState(false);
  const tripTag = trip && mode === "expense" && !tx && !queued && !offTrip && onTrip(trip, date) ? trip.tag : null;

  function chooseMode(m: Mode) {
    setMode(m);
    // An unusual category an old entry has stays until another is picked.
    if (base && base.kind === m && category === base.category) return;
    const fallback =
      m === "income" && !catalog.names("income").includes(category)
        ? "বেতন"
        : m === "expense" && !catalog.names("expense").includes(category)
          ? "খাবার"
          : null;
    if (fallback) {
      setCategory(fallback);
      setSub(null);
    }
  }

  // The receiving wallet can never be the sending one.
  const toW = toWallet === wallet ? WALLETS.find((w) => w.id !== wallet)!.id : toWallet;
  const suggested = mode === "transfer" ? usualCharge(wallet, toW, parseAmountInput(amount) ?? 0) : null;

  /** No connection: keep it in this browser; OfflineSync sends it once the app is back online. */
  function keepOffline(item: Parameters<typeof enqueue>[0]) {
    void enqueue(item);
    haptic("success");
    onClose();
    toast(t("অফলাইনে রাখা হলো, নেট এলে নিজে থেকে সেভ হবে", "Kept offline; it will save when you're back online"));
  }

  /** A waiting entry: its new values replace the old in the queue, to be sent as they are now. */
  function keepEdited(content: QueuedContent) {
    if (!queued) return;
    if (!updateQueued(queued.id, content)) {
      setError(t("এটি এর মধ্যেই সেভ হয়ে গেছে। এখন হিসাবের তালিকা থেকে এডিট করুন।", "This was saved meanwhile. Edit it from your entries now."));
      return;
    }
    haptic("success");
    onClose();
    toast(t("বদল রাখা হলো, নেট এলে এভাবেই সেভ হবে", "Changed; it will save like this when you're back online"));
  }

  /** Deletes a waiting entry, with a moment to take it back. */
  function dropQueued() {
    if (!queued) return;
    const item = queued;
    // A waiting edit of a saved entry: deleting it means deleting the entry, once back online.
    if (item.kind === "entry" && item.input.id && item.base && (item.input.mode === "expense" || item.input.mode === "income")) {
      const e = item.input;
      void keepChange(
        { kind: "delete", input: { id: e.id!, kind: e.mode as "expense" | "income", amount: e.amount, category: e.category ?? "", note: e.note, date: e.date, wallet: e.wallet ?? "cash" } },
        item.base,
      );
      haptic("delete");
      onClose();
      toast(t("মোছা রাখা হলো, নেট এলে মুছে যাবে", "Delete kept; it happens when you're back online"), { label: t("ফেরান", "Undo"), run: () => restoreQueued(item) });
      return;
    }
    dequeue(item.id);
    onClose();
    toast(t("১টি অফলাইন হিসাব মুছে ফেলা হলো", "1 offline entry deleted"), { label: t("ফেরান", "Undo"), run: () => restoreQueued(item) });
  }

  /**
   * Deletes the saved entry being edited, with a moment to take it back: "ফেরান" saves it again
   * under its old id, with the values it had when the sheet opened (not the ones being typed).
   */
  function deleteSaved() {
    if (!tx) return;
    const old = tx;
    // Without a connection: kept, and deleted once back online, unless changed elsewhere since.
    const keepDelete = () => {
      void keepChange(
        { kind: "delete", input: { id: old.id, kind: old.kind, amount: old.amount, category: old.category, note: old.note, date: old.date, wallet: old.wallet } },
        old.updated!,
      );
      haptic("delete");
      onClose();
      toast(t("মোছা রাখা হলো, নেট এলে মুছে যাবে", "Delete kept; it happens when you're back online"));
    };
    if (offline) {
      if (old.updated) return keepDelete();
      setError(t("মুছতে নেট লাগবে। নেট এলে আবার চেষ্টা করুন।", "Deleting needs a connection. Please try again when you're back online."));
      return;
    }
    start(async () => {
      let res;
      try {
        res = await deleteTx(old.id);
      } catch {
        if (old.updated) return keepDelete();
        setError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
        return;
      }
      if (!res.ok) return setError(res.message);
      haptic("delete");
      onClose();
      toast(res.message, {
        label: t("ফেরান", "Undo"),
        run: async () => {
          const back = await saveEntry({
            mode: old.kind,
            amount: old.amount,
            date: old.date,
            note: old.note,
            category: old.category,
            sub: old.sub,
            wallet: old.wallet,
            clientId: old.id,
          }).catch(() => null);
          toast(back?.ok ? t("হিসাব ফিরিয়ে আনা হয়েছে", "Entry restored") : t("ফেরানো যায়নি। আবার চেষ্টা করুন।", "Couldn't undo. Please try again."));
        },
      });
    });
  }

  function addQuick(n: number) {
    const cur = parseAmountInput(amount);
    setAmount(String((cur && Number.isFinite(cur) ? cur : 0) + n));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = parseAmountInput(amount);
    // Less than half a paisa rounds to 0.00, which can't be saved.
    if (value === null || !Number.isFinite(value) || value < 0.005) {
      setError(t("টাকার পরিমাণ দিন।", "Enter an amount."));
      return;
    }
    // The server's limits, checked here too: an entry kept offline is only checked when sent.
    if (value >= 1e9) {
      setError(t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount."));
      return;
    }
    if (!isDate(date)) {
      setError(t("তারিখটি ঠিক নয়।", "Enter a valid date."));
      return;
    }
    if (mode === "due" && !person.trim()) {
      setError(t("ব্যক্তির নাম দিন।", "Enter the person's name."));
      return;
    }
    setError("");
    if (mode === "transfer") {
      const charge = parseAmountInput(fee);
      if (charge !== null && (!Number.isFinite(charge) || charge < 0)) {
        setError(t("চার্জের অঙ্কটি ঠিক নয়।", "Enter a valid charge."));
        return;
      }
      if (charge !== null && charge >= 1e9) {
        setError(t("চার্জের অঙ্কটি ঠিক নয়।", "Enter a valid charge."));
        return;
      }
      const transfer = { from: wallet, to: toW, amount: value, fee: charge ?? 0, date, note };
      if (queued) return keepEdited({ kind: "transfer", input: transfer });
      if (offline) return keepOffline({ kind: "transfer", input: transfer });
      // Saved in the background, as an entry is: the sheet closes at once, and the wallets move
      // a moment later (components/OfflineSync), with any low-balance warning then.
      void enqueue({ kind: "transfer", input: transfer, id: crypto.randomUUID(), live: true });
      haptic("success");
      onClose();
      toast(t("ট্রান্সফার সংরক্ষিত হয়েছে", "Transfer saved"));
      return;
    }
    const input: EntryInput = {
      id: tx?.id,
      mode,
      amount: value,
      date,
      note: tripTag ? withTag(note, tripTag) : note,
      ...(mode === "expense" && (knownShop !== undefined || shopTyped) ? { shop: cleanShop(shop) } : {}),
      category,
      sub,
      wallet: mode === "due" ? (dueWallet === "none" ? undefined : dueWallet) : wallet,
      person,
      direction,
      dueOn,
    };
    if (mode === "expense" && cleanShop(shop)) rememberShops([cleanShop(shop)]);
    if (queued) return keepEdited({ kind: "entry", input });
    // An edit kept to send later carries when the entry last changed as this phone saw it: sent
    // after a newer edit made elsewhere, it is refused rather than undoing that one.
    const keepEdit = () => {
      void keepChange({ kind: "entry", input: { ...input, id: tx!.id } }, tx!.updated!);
      haptic("success");
      onClose();
      toast(t("বদল রাখা হলো, নেট এলে সেভ হবে", "Change kept; it saves when you're back online"));
    };
    if (offline && tx) {
      if (tx.updated && (mode === "expense" || mode === "income")) return keepEdit();
      setError(t("এডিট করতে নেট লাগবে। নেট এলে আবার চেষ্টা করুন।", "Editing needs a connection. Please try again when you're back online."));
      return;
    }
    if (offline) return keepOffline({ kind: "entry", input });
    // An expense or income is saved in the background: the sheet closes at once and the entry is
    // on the list at once (laid over it from the queue, components/use-pending-rows), as if it
    // were already saved; the server has it a moment later (components/OfflineSync), and a
    // budget warning comes then. Without an answer it simply waits, as one made offline.
    // A new due too: the dues list has it a moment later.
    if (mode === "due" && !tx) {
      void enqueue({ kind: "entry", input, id: crypto.randomUUID(), live: true });
      haptic("success");
      onClose();
      toast(t("বাকি/পাওনার হিসাব যুক্ত হয়েছে", "Due added"));
      router.push("/dues");
      return;
    }
    if (mode === "expense" || mode === "income") {
      if (!tx) {
        void enqueue({ kind: "entry", input, id: crypto.randomUUID(), live: true });
        haptic("success");
        onClose();
        toast(t("নতুন হিসাব সংরক্ষিত হয়েছে", "Entry saved"));
        return;
      }
      if (tx.updated) {
        void keepChange({ kind: "entry", input: { ...input, id: tx.id } }, tx.updated, true);
        haptic("success");
        onClose();
        toast(t("লেনদেন আপডেট হয়েছে", "Transaction updated"));
        return;
      }
    }
    const clientId = tx?.id ? undefined : crypto.randomUUID();
    start(async () => {
      let res;
      try {
        res = await saveEntry({ ...input, clientId });
      } catch {
        // No answer: a new entry waits offline (same id, so it saves once); so does an edit, with
        // the time it was seen at.
        if (clientId) return keepOffline({ kind: "entry", input, id: clientId });
        if (tx?.updated && (mode === "expense" || mode === "income")) return keepEdit();
        setError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
        return;
      }
      if (!res.ok) {
        setError(res.message);
        return;
      }
      haptic("success");
      onClose();
      toast(res.warning ? `${res.message} · ⚠ ${res.warning}` : res.message);
      if (mode === "due") router.push("/dues");
    });
  }

  const modes = (
    [
      ["expense", t("ব্যয়", "Expense")],
      ["income", t("আয়", "Income")],
      ...(tx
        ? []
        : [
            ["due", t("বাকি", "Due")],
            ["transfer", t("ট্রান্সফার", "Transfer")],
          ]),
    ] as [Mode, string][]
  );
  const row = "flex w-full items-center gap-3 px-4 py-3.5 text-left";
  const rowLabel = "w-16 shrink-0 text-sm font-semibold text-slate-500";

  return (
    <Sheet
      title={
        tx ? t("হিসাব সম্পাদনা করুন", "Edit entry") : queued ? t("অফলাইন হিসাব এডিট", "Edit offline entry") : t("নতুন হিসাব যোগ করুন", "Add an entry")
      }
      onClose={onClose}
      header={
        <div className="flex items-center justify-between gap-2">
          <span className="w-8" aria-hidden="true" />
          <div className="flex rounded-xl bg-slate-100 p-0.5" role="group" aria-label={t("হিসাবের ধরন", "Entry type")}>
            {modes.map(([m, label]) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => chooseMode(m)}
                className={`rounded-[10px] px-3 py-1.5 text-xs font-bold transition ${
                  mode === m ? `bg-white shadow-sm ${MODE_TEXT[m]}` : "text-slate-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("বন্ধ করুন", "Close")}
            className="rounded-xl bg-slate-100 p-1.5 text-slate-500 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      }
      overlay={
        picking &&
        (mode === "expense" || mode === "income") && (
          <CategoryPicker
            kind={mode}
            category={category}
            sub={sub}
            onClose={() => setPicking(false)}
            onDone={(c, s) => {
              setCategory(c);
              setSub(s);
              setPicking(false);
            }}
          />
        )
      }
    >
      <form autoComplete="off" onSubmit={submit} className="space-y-4 bg-slate-50 px-4 pb-6 pt-5">
        {queued && (
          <p className="flex items-center gap-2 rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900">
            <CloudOff className="h-4 w-4 shrink-0" />
            {t("অফলাইনে রাখা হিসাব · নেট এলে এভাবেই সেভ হবে", "Kept offline · it will save like this when you're back online")}
          </p>
        )}
        <div className="text-center">
          <label htmlFor="entryAmount" className="sr-only">
            {t("টাকার পরিমাণ", "Amount")}
          </label>
          <div className="flex items-baseline justify-center gap-1">
            <span className={`font-num text-3xl font-extrabold ${amount ? MODE_TEXT[mode] : "text-slate-300"}`}>৳</span>
            <LineInput
              id="entryAmount"
              inputMode="decimal"
              {...focusOnOpen(!tx && !queued)}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              size={Math.max(amount.length, 1)}
              className="font-num min-w-[1ch] max-w-full bg-transparent text-center text-5xl font-extrabold text-slate-900 placeholder:text-slate-300 focus:outline-hidden"
            />
          </div>
          <div className="mt-3 flex justify-center gap-2">
            {[100, 500, 1000].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => addQuick(n)}
                className="font-num rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 transition hover:text-emerald-700 hover:ring-emerald-300"
              >
                +{bn(n, lang)}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-100">
          {mode === "transfer" ? (
            <>
              <WalletChoice label={t("থেকে", "From")} value={wallet} open={walletOpen} onOpen={setWalletOpen} onChange={setWallet} />
              <WalletChoice label={t("যাবে", "To")} value={toW} open={toOpen} onOpen={setToOpen} onChange={setToWallet} exclude={wallet} />
              <label htmlFor="transferFee" className={row}>
                <span className={rowLabel}>{t("চার্জ", "Charge")}</span>
                <LineInput
                  id="transferFee"
                  inputMode="decimal"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder={t("না থাকলে খালি রাখুন", "Leave empty if none")}
                  className="font-num min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden"
                />
              </label>
              {/* Cash out of bKash or Nagad: the usual charge, one tap to fill in (and still changeable). */}
              {suggested && String(suggested.charge) !== fee.trim() && (
                <button type="button" onClick={() => setFee(String(suggested.charge))} className="flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left text-xs font-semibold text-emerald-700">
                  <span>{t(`ক্যাশ আউটের সাধারণ চার্জ (${bn(suggested.percent, lang)}%) বসান`, `Use the usual cash-out charge (${suggested.percent}%)`)}</span>
                  <span className="font-num font-bold">{money(suggested.charge)}</span>
                </button>
              )}
            </>
          ) : mode !== "due" ? (
            <>
              <button type="button" onClick={() => setPicking(true)} className={`${row} hover:bg-slate-50`}>
                <span className={rowLabel}>{t("খাত", "Category")}</span>
                <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                  <CatIcon name={category} size="sm" />
                  <span className="truncate text-sm font-bold text-slate-900">
                    {nameIn(category, lang)}
                    {sub && <span className="font-semibold text-slate-500"> › {catalog.subName(category, sub, lang)}</span>}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
              </button>

              <WalletChoice label={t("ওয়ালেট", "Wallet")} value={wallet} open={walletOpen} onOpen={setWalletOpen} onChange={setWallet} />
            </>
          ) : (
            <>
              <div className={row}>
                <span className={rowLabel}>{t("ধরন", "Type")}</span>
                <div className="flex flex-1 justify-end gap-1.5">
                  <button
                    type="button"
                    aria-pressed={direction === "lent"}
                    onClick={() => setDirection("lent")}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ring-1 ${
                      direction === "lent" ? "bg-emerald-50 text-emerald-800 ring-emerald-500" : "text-slate-500 ring-slate-200"
                    }`}
                  >
                    <ArrowDownCircle className="h-3.5 w-3.5" />
                    {t("পাবো", "I lent")}
                  </button>
                  <button
                    type="button"
                    aria-pressed={direction === "borrowed"}
                    onClick={() => setDirection("borrowed")}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ring-1 ${
                      direction === "borrowed" ? "bg-rose-50 text-rose-800 ring-rose-500" : "text-slate-500 ring-slate-200"
                    }`}
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" />
                    {t("দেবো", "I borrowed")}
                  </button>
                </div>
              </div>
              <label htmlFor="duePerson" className={row}>
                <span className={rowLabel}>{t("কার সাথে", "Person")}</span>
                <LineInput
                  id="duePerson"
                  value={person}
                  onChange={(e) => setPerson(e.target.value)}
                  maxLength={60}
                  placeholder={t("নাম লিখুন", "Name")}
                  className="min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden"
                />
                <ContactButton onPick={([n]) => setPerson(n)} className="-my-1.5 -mr-1.5 h-9 w-9" />
              </label>
              <WalletChoice
                label={direction === "lent" ? t("দিলাম", "From") : t("এলো", "Into")}
                value={dueWallet}
                open={walletOpen}
                onOpen={setWalletOpen}
                onChange={setDueWallet}
                none={t("ওয়ালেটে নয়", "No wallet")}
              />
              <label htmlFor="dueOn" className={`${row} relative cursor-pointer hover:bg-slate-50`}>
                <span className={rowLabel}>{t("ফেরত", "Pay back")}</span>
                <span className={`flex-1 truncate text-right text-sm ${dueOn ? "font-bold text-slate-900" : "text-slate-400"}`}>
                  {isDate(dueOn) ? dayLabel(dueOn, lang) : t("কবে? (রিমাইন্ডার পাবেন)", "When? (you'll get a reminder)")}
                </span>
                {dueOn ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setDueOn("");
                    }}
                    aria-label={t("ফেরতের তারিখ মুছুন", "Clear pay-back date")}
                    className="relative z-10 shrink-0 rounded-md p-0.5 text-slate-400 hover:text-rose-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                )}
                <input
                  id="dueOn"
                  type="date"
                  value={dueOn}
                  min={date}
                  onChange={(e) => setDueOn(e.target.value)}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </>
          )}

          <label htmlFor="entryDate" className={`${row} relative cursor-pointer hover:bg-slate-50`}>
            <span className={rowLabel}>{t("তারিখ", "Date")}</span>
            <span className="flex-1 truncate text-right text-sm font-bold text-slate-900">{isDate(date) ? dayLabel(date, lang) : "—"}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
            <input
              id="entryDate"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>

          {mode === "expense" && (
            <div className="group">
            <label htmlFor="entryShop" className={row}>
              <Store className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="sr-only">{t("দোকান", "Shop")}</span>
              <LineInput
                id="entryShop"
                value={shop}
                onChange={(e) => {
                  setShop(e.target.value);
                  setShopTyped(true);
                }}
                maxLength={SHOP_MAX}
                placeholder={t("দোকান বা জায়গা (ঐচ্ছিক)", "Shop or place (optional)")}
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
              />
            </label>
            <Suggest
              options={shops}
              value={shop}
              onPick={(name) => {
                setShop(name);
                setShopTyped(true);
              }}
              field="entryShop"
              label={t("আগের দোকান", "Shops used before")}
              className="px-4 pb-2.5"
            />
            </div>
          )}

          <label htmlFor="entryNote" className={row}>
            <span className="sr-only">{t("নোট", "Note")}</span>
            <LineInput
              id="entryNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={100}
              placeholder={t("নোট (ঐচ্ছিক), #ট্যাগ দিয়ে দল করুন", "Note (optional), #tag to group")}
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
            />
          </label>
          {tripTag && trip && (
            <div className="flex items-center gap-2 bg-sky-50 py-1 pl-4 pr-1">
              <Luggage className="h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-sky-800">{t(`${trip.name} ট্রিপে যাবে · #${tripTag}`, `Goes on the ${trip.name} trip · #${tripTag}`)}</span>
              <button
                type="button"
                onClick={() => setOffTrip(true)}
                aria-label={t("এই খরচ ট্রিপে নয়", "Not a trip expense")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sky-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-center text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          {queued && (
            <button
              type="button"
              onClick={dropQueued}
              aria-label={t("এই অফলাইন হিসাব মুছুন", "Delete this offline entry")}
              className="flex w-13 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 transition hover:bg-rose-100"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          )}
          {tx && (
            <button
              type="button"
              onClick={deleteSaved}
              disabled={pending}
              aria-label={t("এই হিসাব মুছুন", "Delete this entry")}
              className="flex w-13 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 transition hover:bg-rose-100 disabled:opacity-60"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          )}
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
          >
            {pending ? t("সংরক্ষণ হচ্ছে…", "Saving…") : queued ? t("বদল রাখুন", "Keep changes") : t("সংরক্ষণ করুন", "Save")}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** A wallet row that opens into a grid of the wallets to choose from. */
export function WalletChoice<V extends WalletId | "none" = WalletId>({
  label,
  value,
  open,
  onOpen,
  onChange,
  exclude,
  none,
}: {
  label: string;
  value: V;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (id: V) => void;
  /** A wallet left out of the choices (the sending one, for the receiving side). */
  exclude?: WalletId;
  /** Adds a "no wallet" choice with this name; choosing it gives "none". */
  none?: string;
}) {
  const lang = useLang();
  const now = WALLETS.find((w) => w.id === value) ?? WALLETS[0];
  const isNone = none !== undefined && value === "none";
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50"
      >
        <span className="w-16 shrink-0 text-sm font-semibold text-slate-500">{label}</span>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
          {isNone ? (
            <>
              <CircleSlash className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="truncate text-sm font-bold text-slate-500">{none}</span>
            </>
          ) : (
            <>
              <WalletIcon id={now.id} size="sm" />
              <span className="truncate text-sm font-bold text-slate-900">{walletLabel(now, lang)}</span>
            </>
          )}
        </span>
        <ChevronRight className={`h-4 w-4 shrink-0 text-slate-300 transition ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-2 px-4 pb-3.5" role="radiogroup" aria-label={label} onKeyDown={(e) => radioKeys(e, false)}>
          {WALLETS.filter((w) => w.id !== exclude).map((w) => {
            const active = value === w.id;
            return (
              <button
                key={w.id}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                onClick={() => {
                  onChange(w.id as V);
                  onOpen(false);
                }}
                className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left ring-1 transition ${
                  active ? "bg-emerald-50 text-emerald-800 ring-emerald-500" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                <WalletIcon id={w.id} size="sm" />
                <span className="truncate text-xs font-bold">{walletLabel(w, lang)}</span>
              </button>
            );
          })}
          {none !== undefined && (
            <button
              type="button"
              role="radio"
              aria-checked={isNone}
              tabIndex={isNone ? 0 : -1}
              onClick={() => {
                onChange("none" as V);
                onOpen(false);
              }}
              className={`col-span-2 flex items-center justify-center gap-2 rounded-xl px-2.5 py-2 ring-1 transition ${
                isNone ? "bg-slate-100 text-slate-800 ring-slate-400" : "bg-white text-slate-500 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              <CircleSlash className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-bold">{none}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A toast that can be pushed off sideways, as Android's snackbars can: it follows the finger, and
 * past a third of its width (or on a quick flick) slides out and is gone; less, and it comes back.
 * A tap on its button still works: only a sideways push takes the touch.
 */
function SwipeAway({ onGone, className, children }: { onGone: () => void; className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; dx: number; side: boolean | null } | null>(null);

  const back = (el: HTMLElement) => {
    el.style.transition = "transform 200ms cubic-bezier(0.2, 0, 0, 1), opacity 200ms";
    el.style.transform = "";
    el.style.opacity = "";
  };

  return (
    <div
      ref={box}
      data-no-ripple
      className={`pointer-events-auto touch-pan-y select-none ${className}`}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse") return;
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, side: null };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        const el = box.current;
        if (!d || !el || e.pointerId !== d.id) return;
        const dx = e.clientX - d.x;
        if (d.side === null) {
          if (Math.abs(dx) < 8 && Math.abs(e.clientY - d.y) < 8) return;
          d.side = Math.abs(dx) > Math.abs(e.clientY - d.y);
          if (d.side) el.setPointerCapture(e.pointerId);
        }
        if (!d.side) return;
        d.dx = dx;
        el.style.transition = "none";
        el.style.transform = `translateX(${dx}px)`;
        el.style.opacity = String(Math.max(0, 1 - Math.abs(dx) / el.offsetWidth));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        const el = box.current;
        drag.current = null;
        if (!d?.side || !el) return;
        const speed = d.dx / Math.max(1, e.timeStamp - d.t);
        if (Math.abs(d.dx) < el.offsetWidth / 3 && !(Math.abs(d.dx) > 24 && Math.abs(speed) > 0.5)) return back(el);
        const off = (d.dx < 0 ? -1 : 1) * (el.offsetWidth + 40);
        const out = el.animate([{ transform: `translateX(${d.dx}px)`, opacity: el.style.opacity }, { transform: `translateX(${off}px)`, opacity: 0 }], {
          duration: 160,
          easing: "cubic-bezier(0.3, 0, 1, 1)",
          fill: "forwards",
        });
        out.onfinish = onGone;
      }}
      onPointerCancel={() => {
        drag.current = null;
        if (box.current) back(box.current);
      }}
    >
      {children}
    </div>
  );
}
