"use client";

import { ArrowDownCircle, ArrowUpCircle, CheckCircle2, ChevronRight, CircleSlash, RotateCcw, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { saveEntry, type EntryInput } from "@/app/[lang]/(app)/entry-actions";
import { saveTransfer } from "@/app/[lang]/(app)/transfer-actions";
import { useCatalog } from "./CatalogProvider";
import { useLang, useT } from "./LangProvider";
import { nameIn } from "@/lib/categories";
import { parseAmountInput } from "@/lib/budget";
import { bn, dayLabel, isDate, todayDhaka } from "@/lib/format";
import { WALLETS, walletLabel, type WalletId } from "@/lib/wallets";
import { enqueue } from "@/lib/offline-queue";
import { radioKeys } from "@/lib/radio-keys";
import CategoryPicker from "./CategoryPicker";
import { useIsOffline } from "@/lib/use-offline";
import CatIcon from "./CatIcon";
import { Modal, Sheet } from "./Sheet";
import WalletIcon from "./WalletIcon";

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
}

interface Confirm {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
  /** What is being confirmed: a delete (the default) or reopening something. */
  kind?: "delete" | "reopen";
}

interface AppUI {
  /** Opens the "নতুন হিসাব" sheet, or the edit sheet when a transaction is given. */
  openEntry: (mode?: Mode, tx?: EditableTx) => void;
  toast: (message: string) => void;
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
  const [sheet, setSheet] = useState<{ mode: Mode; tx?: EditableTx; key: number } | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [ask, setAsk] = useState<Confirm | null>(null);
  const [asking, startAsk] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((message: string) => {
    setToastText(message);
    if (timer.current) clearTimeout(timer.current);
    // Longer messages (budget warnings) stay up longer.
    timer.current = setTimeout(() => setToastText(null), message.length > 40 ? 5000 : 2400);
  }, []);

  const ui = useMemo<AppUI>(
    () => ({
      openEntry: (mode = "expense", tx) => setSheet({ mode: tx ? tx.kind : mode, tx, key: Date.now() }),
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
        {sheet && <EntrySheet key={sheet.key} mode={sheet.mode} tx={sheet.tx} onClose={() => setSheet(null)} toast={toast} />}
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
                    } catch {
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
          toastText ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        }`}
      >
        {toastText && (
          <div className="flex w-max max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-white shadow-lg sm:max-w-88">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            {toastText}
          </div>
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
  onClose,
  toast,
}: {
  mode: Mode;
  tx?: EditableTx;
  onClose: () => void;
  toast: (m: string) => void;
}) {
  const router = useRouter();
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [amount, setAmount] = useState(tx ? String(tx.amount) : "");
  const [category, setCategory] = useState(tx?.category ?? (initialMode === "income" ? "বেতন" : "খাবার"));
  const [sub, setSub] = useState<string | null>(tx?.sub ?? null);
  const [picking, setPicking] = useState(false);
  const [wallet, setWallet] = useState<WalletId>(tx?.wallet ?? "cash");
  const [walletOpen, setWalletOpen] = useState(false);
  const [toWallet, setToWallet] = useState<WalletId>("bkash");
  const [toOpen, setToOpen] = useState(false);
  const [fee, setFee] = useState("");
  const [direction, setDirection] = useState<"lent" | "borrowed">("lent");
  const [person, setPerson] = useState("");
  const [dueOn, setDueOn] = useState("");
  // A due's wallet; "none" for one that never touched a wallet (an old due written down now).
  const [dueWallet, setDueWallet] = useState<WalletId | "none">("cash");
  const [date, setDate] = useState(tx?.date ?? todayDhaka());
  const [note, setNote] = useState(tx?.note ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const offline = useIsOffline();

  function chooseMode(m: Mode) {
    setMode(m);
    // An unusual category an old entry has stays until another is picked.
    if (tx && tx.kind === m && category === tx.category) return;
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

  /** No connection: keep it in this browser; OfflineSync sends it once the app is back online. */
  function keepOffline(item: Parameters<typeof enqueue>[0]) {
    void enqueue(item);
    onClose();
    toast(t("অফলাইনে রাখা হলো, নেট এলে নিজে থেকে সেভ হবে", "Kept offline; it will save when you're back online"));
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
      if (offline) return keepOffline({ kind: "transfer", input: transfer });
      // One id for this save, kept if it has to wait offline, so it is never saved twice.
      const clientId = crypto.randomUUID();
      start(async () => {
        let res;
        try {
          res = await saveTransfer({ ...transfer, clientId });
        } catch {
          // No answer (a weak connection the phone still calls online): keep it, don't lose it.
          return keepOffline({ kind: "transfer", input: transfer, id: clientId });
        }
        if (!res.ok) return setError(res.message);
        onClose();
        toast(res.warning ? `${res.message} · ⚠ ${res.warning}` : res.message);
      });
      return;
    }
    const input: EntryInput = {
      id: tx?.id,
      mode,
      amount: value,
      date,
      note,
      category,
      sub,
      wallet: mode === "due" ? (dueWallet === "none" ? undefined : dueWallet) : wallet,
      person,
      direction,
      dueOn,
    };
    // An edit is never kept to send later: sent after a newer edit, it would undo that one.
    if (offline && tx) {
      setError(t("এডিট করতে নেট লাগবে। নেট এলে আবার চেষ্টা করুন।", "Editing needs a connection. Please try again when you're back online."));
      return;
    }
    if (offline) return keepOffline({ kind: "entry", input });
    const clientId = tx?.id ? undefined : crypto.randomUUID();
    start(async () => {
      let res;
      try {
        res = await saveEntry({ ...input, clientId });
      } catch {
        // No answer: a new entry waits offline (same id, so it saves once); an edit can't wait.
        if (clientId) return keepOffline({ kind: "entry", input, id: clientId });
        setError(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
        return;
      }
      if (!res.ok) {
        setError(res.message);
        return;
      }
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
      title={tx ? t("হিসাব সম্পাদনা করুন", "Edit entry") : t("নতুন হিসাব যোগ করুন", "Add an entry")}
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
      <form onSubmit={submit} className="space-y-4 bg-slate-50 px-4 pb-6 pt-5">
        <div className="text-center">
          <label htmlFor="entryAmount" className="sr-only">
            {t("টাকার পরিমাণ", "Amount")}
          </label>
          <div className="flex items-baseline justify-center gap-1">
            <span className={`font-num text-3xl font-extrabold ${amount ? MODE_TEXT[mode] : "text-slate-300"}`}>৳</span>
            <input
              id="entryAmount"
              inputMode="decimal"
              autoFocus={!tx}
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
                <input
                  id="transferFee"
                  inputMode="decimal"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder={t("না থাকলে খালি রাখুন", "Leave empty if none")}
                  className="font-num min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden"
                />
              </label>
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
                <input
                  id="duePerson"
                  value={person}
                  onChange={(e) => setPerson(e.target.value)}
                  maxLength={60}
                  placeholder={t("নাম লিখুন", "Name")}
                  className="min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden"
                />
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

          <label htmlFor="entryNote" className={row}>
            <span className="sr-only">{t("নোট", "Note")}</span>
            <input
              id="entryNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={100}
              placeholder={t("নোট (ঐচ্ছিক), #ট্যাগ দিয়ে দল করুন", "Note (optional), #tag to group")}
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="text-center text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
        >
          {pending ? t("সংরক্ষণ হচ্ছে…", "Saving…") : t("সংরক্ষণ করুন", "Save")}
        </button>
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
