"use client";

import { ArrowDownCircle, ArrowUpCircle, CheckCircle2, ChevronRight, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { saveEntry, type EntryInput } from "@/app/[lang]/(app)/entry-actions";
import { useCatalog } from "./CatalogProvider";
import { useLang, useT } from "./LangProvider";
import { nameIn } from "@/lib/categories";
import { parseAmountInput } from "@/lib/budget";
import { bn, todayDhaka } from "@/lib/format";
import { WALLETS, walletLabel, type WalletId } from "@/lib/wallets";
import CategoryPicker from "./CategoryPicker";
import CatIcon from "./CatIcon";
import { Modal, Sheet } from "./Sheet";
import WalletIcon from "./WalletIcon";

type Mode = "expense" | "income" | "due";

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
    timer.current = setTimeout(() => setToastText(null), 2400);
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
              <Trash2 className="h-5 w-5" />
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
                    await ask.onConfirm();
                    setAsk(null);
                  })
                }
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {asking ? t("মুছছি…", "Deleting…") : ask.confirmLabel}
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
          <div className="flex items-center gap-2 whitespace-nowrap rounded-full bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {toastText}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

const MODE_BTN: Record<Mode, string> = {
  expense: "bg-rose-600 text-white",
  income: "bg-emerald-600 text-white",
  due: "bg-amber-600 text-white",
};

const field =
  "w-full rounded-xl border border-slate-200 bg-slate-50 focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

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
  const [direction, setDirection] = useState<"lent" | "borrowed">("lent");
  const [person, setPerson] = useState("");
  const [date, setDate] = useState(tx?.date ?? todayDhaka());
  const [note, setNote] = useState(tx?.note ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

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

  function addQuick(n: number) {
    const cur = parseAmountInput(amount);
    setAmount(String((cur && Number.isFinite(cur) ? cur : 0) + n));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = parseAmountInput(amount);
    if (value === null || !Number.isFinite(value) || value <= 0) {
      setError(t("টাকার পরিমাণ দিন।", "Enter an amount."));
      return;
    }
    setError("");
    const input: EntryInput = { id: tx?.id, mode, amount: value, date, note, category, sub, wallet, person, direction };
    start(async () => {
      const res = await saveEntry(input);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onClose();
      toast(res.message);
      if (mode === "due") router.push("/dues");
    });
  }

  return (
    <Sheet
      title={tx ? t("হিসাব সম্পাদনা করুন", "Edit entry") : t("নতুন হিসাব যোগ করুন", "Add an entry")}
      onClose={onClose}
      overlay={
        picking &&
        mode !== "due" && (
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
      <form onSubmit={submit} className="space-y-4 p-5">
        <div className={`grid gap-1.5 rounded-2xl bg-slate-100 p-1 ${tx ? "grid-cols-2" : "grid-cols-3"}`}>
          {(
            [
              ["expense", t("ব্যয় (Expense)", "Expense")],
              ["income", t("আয় (Income)", "Income")],
              ...(tx ? [] : [["due", t("বাকি/পাওনা", "Dues")]]),
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => chooseMode(m)}
              className={`rounded-xl py-2 text-xs font-bold transition ${mode === m ? MODE_BTN[m] : "text-slate-600"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="entryAmount" className="mb-1 block text-xs font-bold text-slate-700">
            {t("টাকার পরিমাণ (Amount)", "Amount")} *
          </label>
          <div className="relative">
            <span className="font-num absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-extrabold text-slate-400">৳</span>
            <input
              id="entryAmount"
              inputMode="decimal"
              autoFocus={!tx}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-2xl font-extrabold focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>
          <div className="mt-2 flex items-center gap-2">
            {[100, 500, 1000].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => addQuick(n)}
                className="font-num flex-1 rounded-xl bg-slate-100 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-700"
              >
                + ৳{bn(n, lang)}
              </button>
            ))}
          </div>
        </div>

        {mode !== "due" ? (
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 block text-xs font-bold text-slate-700">{t("খাত ও ধরন (Category)", "Category")}</p>
              <button
                type="button"
                onClick={() => setPicking(true)}
                className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-emerald-400"
              >
                <CatIcon name={category} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">
                    {nameIn(category, lang)}
                    {sub && <span className="text-slate-500"> › {catalog.subName(category, sub, lang)}</span>}
                  </span>
                  <span className="block truncate text-[11px] text-slate-400">{t(
                      `${catalog.groupOf(category)?.name ?? "খাত"} · বদলাতে ট্যাপ করুন`,
                      `${nameIn(catalog.groupOf(category)?.name ?? "", lang) || "Category"} · Tap to change`,
                    )}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            </div>

            <div>
              <p className="mb-1.5 block text-xs font-bold text-slate-700">{t("ওয়ালেট / মাধ্যম (Wallet)", "Wallet")}</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("ওয়ালেট", "Wallet")}>
                {WALLETS.map((w) => {
                  const active = wallet === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setWallet(w.id)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                        active ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <WalletIcon id={w.id} size="sm" />
                      <span className="truncate text-xs font-bold">{walletLabel(w, lang)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div>
              <p className="mb-1.5 block text-xs font-bold text-slate-700">{t("বাকির ধরন (Due Type)", "Type")}</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={direction === "lent"}
                  onClick={() => setDirection("lent")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold ${
                    direction === "lent" ? "border-2 border-emerald-600 bg-emerald-50 text-emerald-800" : "border border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <ArrowDownCircle className="h-4 w-4" />
                  {t("পাবো (ধার দিয়েছি)", "I lent")}
                </button>
                <button
                  type="button"
                  aria-pressed={direction === "borrowed"}
                  onClick={() => setDirection("borrowed")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold ${
                    direction === "borrowed" ? "border-2 border-rose-600 bg-rose-50 text-rose-800" : "border border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <ArrowUpCircle className="h-4 w-4" />
                  {t("দেবো (ধার নিয়েছি)", "I borrowed")}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="duePerson" className="mb-1 block text-xs font-bold text-slate-700">
                {t("ব্যক্তির নাম (Person Name)", "Person's name")} *
              </label>
              <input
                id="duePerson"
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                maxLength={60}
                placeholder={t("যেমন: তানভীর হাসান, রাকিব...", "e.g. Tanvir Hasan, Rakib...")}
                className={`${field} px-3.5 py-2.5 text-sm`}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="entryDate" className="mb-1 block text-xs font-bold text-slate-700">
              {t("তারিখ (Date)", "Date")}
            </label>
            <input
              id="entryDate"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${field} font-num px-3 py-2 text-xs font-semibold`}
            />
          </div>
          <div>
            <label htmlFor="entryNote" className="mb-1 block text-xs font-bold text-slate-700">
              {t("নোট (Note)", "Note")}
            </label>
            <input
              id="entryNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={100}
              placeholder={t("সংক্ষিপ্ত বিবরণ...", "Short description...")}
              className={`${field} px-3 py-2 text-xs`}
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
        >
          {pending ? t("সংরক্ষণ হচ্ছে…", "Saving…") : t("হিসাব সংরক্ষণ করুন (Save)", "Save entry")}
        </button>
      </form>
    </Sheet>
  );
}
