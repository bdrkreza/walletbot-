"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowLeft, CalendarClock, ChevronRight, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { Suspense, useState, useTransition } from "react";
import { useAppUI, WalletChoice } from "@/components/AppUI";
import CategoryPicker from "@/components/CategoryPicker";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { IncomeAmount } from "@/components/PrivateIncome";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { parseAmountInput } from "@/lib/budget";
import { nameIn } from "@/lib/categories";
import { bn, money, shiftMonth, shortDate } from "@/lib/format";
import type { Recurring } from "@/lib/recurring";
import { salaryDate } from "@/lib/salary";
import { walletLabel, walletMeta, type WalletId } from "@/lib/wallets";
import { runOrKeep } from "@/lib/offline-run";
import { focusOnOpen } from "@/lib/focus";
import { useWaitingItems } from "@/components/use-waiting-items";
import { applyRecurring } from "@/lib/waiting-apply";
import type { Repeat } from "@/lib/repeats";
import RepeatFinder from "./RepeatFinder";

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";

/** When the entry is next added: this month's day if it is still to come, else next month's. */
function nextDate(r: Pick<Recurring, "day" | "lastMonth">, today: string) {
  const month = today.slice(0, 7);
  const thisMonth = salaryDate(month, r.day);
  return r.lastMonth !== month && today <= thisMonth ? thisMonth : salaryDate(shiftMonth(month, 1), r.day);
}

function RecurringView({
  items,
  missing,
  today,
  repeats = [],
}: {
  items: Recurring[];
  missing: boolean;
  today: string;
  /** Spending that seems to come every month (lib/repeats). Optional: a screen kept from before has none. */
  repeats?: Repeat[];
}) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<Recurring | "new" | null>(null);
  const [busy, start] = useTransition();

  const monthly = (kind: Recurring["kind"]) => items.filter((r) => r.active && r.kind === kind).reduce((s, r) => s + r.amount, 0);

  function remove(r: Recurring) {
    confirm({
      title: t("মুছে ফেলবেন?", "Delete this?"),
      message: t("আর নিজে থেকে যোগ হবে না। আগে যোগ হওয়া হিসাবগুলো থাকবে।", "It won't be added any more. Entries already added stay."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () =>
        toast((await runOrKeep("deleteRecurring", [r.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`মুছবে · ${r.note || nameIn(r.category, lang)}`, `To delete · ${r.note || nameIn(r.category, lang)}`), amount: r.amount })).message),
    });
  }

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("নিয়মিত হিসাব", "Repeating entries")}</h2>
        <p className="text-xs text-slate-500">
          {t("বাসা ভাড়া, বিল, রিচার্জ: প্রতি মাসে নির্দিষ্ট দিনে নিজে থেকে যোগ হবে", "Rent, bills, recharge: added automatically on their day each month")}
        </p>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {!missing && <RepeatFinder repeats={repeats} items={items} />}

      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-rose-200/80 bg-rose-50/90 p-3.5">
            <span className="text-xs font-bold text-rose-700">{t("প্রতি মাসের খরচ", "Monthly spending")}</span>
            <div className="font-num mt-1 text-xl font-extrabold text-rose-800">{money(monthly("expense"))}</div>
          </div>
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/90 p-3.5">
            <span className="text-xs font-bold text-emerald-700">{t("প্রতি মাসের আয়", "Monthly income")}</span>
            <div className="font-num mt-1 text-xl font-extrabold text-emerald-800"><IncomeAmount>{money(monthly("income"))}</IncomeAmount></div>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className={`${CARD} p-8 text-center`}>
          <CalendarClock className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-xs font-bold text-slate-700">{t("এখনো কোনো নিয়মিত হিসাব নেই", "No repeating entries yet")}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{t("নিচের বোতামে যোগ করুন", "Add one with the button below")}</p>
        </div>
      ) : (
        <ul className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
          {items.map((r) => {
            const title = r.note || catalog.subName(r.category, r.sub, lang) || nameIn(r.category, lang);
            return (
              <li key={r.id}>
                {/* Pushed right to edit, left to delete (still asked first), as its buttons do. */}
                <SwipeRow onEdit={() => setEditing(r)} onDelete={() => remove(r)} className={`flex items-center gap-3 px-3.5 py-3 ${r.active ? "" : "opacity-55"}`}>
                <CatIcon name={r.category} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{title}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {r.active
                      ? t(`প্রতি মাসের ${bn(r.day)} তারিখ · পরের বার ${shortDate(nextDate(r, today), lang)}`, `Day ${r.day} monthly · next ${shortDate(nextDate(r, today), lang)}`)
                      : t("বন্ধ আছে", "Paused")}
                    {" · "}
                    {walletLabel(walletMeta(r.wallet), lang)}
                  </p>
                  <div className="mt-1 flex gap-3">
                    <button type="button" onClick={() => setEditing(r)} className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400 hover:text-blue-600">
                      <Pencil className="h-3 w-3" /> {t("এডিট", "Edit")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        start(async () =>
                          toast(
                            (
                              await runOrKeep("setRecurringActive", [r.id, !r.active], t, {
                                label: r.active ? t(`বন্ধ · ${title}`, `Pause · ${title}`) : t(`চালু · ${title}`, `Turn on · ${title}`),
                                done: r.active ? t("বন্ধ করা হয়েছে", "Paused") : t("আবার চালু হয়েছে", "Turned on"),
                                amount: r.amount,
                              })
                            ).message,
                          ),
                        )
                      }
                      className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400 hover:text-amber-600"
                    >
                      {r.active ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {r.active ? t("বন্ধ করুন", "Pause") : t("চালু করুন", "Resume")}
                    </button>
                    <button type="button" onClick={() => remove(r)} className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400 hover:text-rose-600">
                      <Trash2 className="h-3 w-3" /> {t("মুছুন", "Delete")}
                    </button>
                  </div>
                </div>
                <span className={`font-num shrink-0 text-sm font-extrabold ${r.kind === "income" ? "text-emerald-600" : "text-rose-600"}`}>
                  {r.kind === "income" ? "+" : "-"}
                  {r.kind === "income" ? <IncomeAmount>{money(r.amount)}</IncomeAmount> : money(r.amount)}
                </span>
                </SwipeRow>
              </li>
            );
          })}
        </ul>
      )}

      <div className="pointer-events-none sticky bottom-4 z-10 flex justify-end">
        <button
          type="button"
          disabled={missing}
          onClick={() => setEditing("new")}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
          {t("নতুন নিয়মিত হিসাব", "New repeating entry")}
        </button>
      </div>

      {editing && (
        <Suspense fallback={null}>
          <RecurringSheet
            item={editing === "new" ? null : editing}
            today={today}
            onClose={() => setEditing(null)}
            onSaved={(m) => {
              setEditing(null);
              toast(m);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

function RecurringSheet({
  item,
  today,
  onClose,
  onSaved,
}: {
  item: Recurring | null;
  today: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const [kind, setKind] = useState<Recurring["kind"]>(item?.kind ?? "expense");
  const [amount, setAmount] = useState(item ? String(item.amount) : "");
  const [category, setCategory] = useState(item?.category ?? "বাসা ভাড়া");
  const [sub, setSub] = useState<string | null>(item?.sub ?? null);
  const [picking, setPicking] = useState(false);
  const [wallet, setWallet] = useState<WalletId>(item?.wallet ?? "cash");
  const [walletOpen, setWalletOpen] = useState(false);
  const [day, setDay] = useState(item?.day ?? 1);
  const [note, setNote] = useState(item?.note ?? "");
  const [addNow, setAddNow] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const validCategory = catalog.names(kind).includes(category) ? category : kind === "income" ? "বেতন" : "অন্যান্য";
  const passed = today >= salaryDate(today.slice(0, 7), day);

  function chooseKind(k: Recurring["kind"]) {
    setKind(k);
    if (!catalog.names(k).includes(category)) {
      setCategory(k === "income" ? "বেতন" : "অন্যান্য");
      setSub(null);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = parseAmountInput(amount);
    if (value === null || !Number.isFinite(value) || value <= 0) return setError(t("টাকার পরিমাণ দিন।", "Enter an amount."));
    setError("");
    start(async () => {
      const res = await runOrKeep("saveRecurring", [{ id: item?.id, kind, amount: value, category: validCategory, sub, wallet, note, day, addNow: !item && passed && addNow }], t, {
        label: item ? t(`নিয়মিত হিসাব বদল · ${note || nameIn(validCategory, lang)}`, `Repeating change · ${note || nameIn(validCategory, lang)}`) : t(`নতুন নিয়মিত হিসাব · ${note || nameIn(validCategory, lang)}`, `New repeating · ${note || nameIn(validCategory, lang)}`),
        amount: value,
      });
      if (res.ok) onSaved(res.message);
      else setError(res.message);
    });
  }

  const row = "flex w-full items-center gap-3 px-4 py-3.5 text-left";
  const rowLabel = "w-16 shrink-0 text-sm font-semibold text-slate-500";

  return (
    <Sheet
      title={item ? t("নিয়মিত হিসাব বদলান", "Edit repeating entry") : t("নতুন নিয়মিত হিসাব", "New repeating entry")}
      onClose={onClose}
      overlay={
        picking && (
          <CategoryPicker
            kind={kind}
            category={validCategory}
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
      <form autoComplete="off" onSubmit={submit} className="space-y-4 bg-slate-50 px-4 pb-6 pt-4">
        <div className="mx-auto flex w-fit rounded-xl bg-slate-100 p-0.5" role="group" aria-label={t("ধরন", "Type")}>
          {(["expense", "income"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => chooseKind(k)}
              className={`rounded-[10px] px-4 py-1.5 text-xs font-bold transition ${
                kind === k ? `bg-white shadow-sm ${k === "income" ? "text-emerald-600" : "text-rose-600"}` : "text-slate-500"
              }`}
            >
              {k === "income" ? t("আয়", "Income") : t("ব্যয়", "Expense")}
            </button>
          ))}
        </div>

        <div className="flex items-baseline justify-center gap-1">
          <span className="font-num text-3xl font-extrabold text-slate-300">৳</span>
          <input
            inputMode="decimal"
            {...focusOnOpen(!item)}
            aria-label={t("টাকার পরিমাণ", "Amount")}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            size={Math.max(amount.length, 1)}
            className="font-num min-w-[1ch] max-w-full bg-transparent text-center text-5xl font-extrabold text-slate-900 placeholder:text-slate-300 focus:outline-hidden"
          />
        </div>

        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-100">
          <button type="button" onClick={() => setPicking(true)} className={`${row} hover:bg-slate-50`}>
            <span className={rowLabel}>{t("খাত", "Category")}</span>
            <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
              <CatIcon name={validCategory} size="sm" />
              <span className="truncate text-sm font-bold text-slate-900">
                {nameIn(validCategory, lang)}
                {sub && <span className="font-semibold text-slate-500"> › {catalog.subName(validCategory, sub, lang)}</span>}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
          </button>
          <WalletChoice label={t("ওয়ালেট", "Wallet")} value={wallet} open={walletOpen} onOpen={setWalletOpen} onChange={setWallet} />
          <label className={row}>
            <span className={rowLabel}>{t("তারিখ", "Day")}</span>
            <select
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
              className="min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 focus:outline-hidden"
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {t(`প্রতি মাসের ${bn(d)} তারিখ`, `Day ${d} of each month`)}
                </option>
              ))}
            </select>
          </label>
          <label className={row}>
            <span className="sr-only">{t("নোট", "Note")}</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={100}
              placeholder={t("নোট, যেমন: বাসা ভাড়া", "Note, e.g. House rent")}
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
            />
          </label>
        </div>

        {day > 28 && <p className="-mt-2 text-xs text-slate-500">{t("ছোট মাসে শেষ দিনে যোগ হবে।", "In shorter months, it is added on the last day.")}</p>}

        {!item && passed && (
          <label className="flex items-center gap-2.5 rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-slate-100">
            <input type="checkbox" checked={addNow} onChange={(e) => setAddNow(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            {t("এ মাসের তারিখ পার হয়ে গেছে, এ মাসেরটাও এখনই যোগ করুন", "This month's day has passed: add this month's entry now too")}
          </label>
        )}

        {error && (
          <p role="alert" className="text-center text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? t("সংরক্ষণ হচ্ছে…", "Saving…") : t("সংরক্ষণ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function RecurringClient(props: import("react").ComponentProps<typeof RecurringView>) {
  useRememberScreen("recurring", props);
  return <RecurringShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function RecurringRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="recurring" fallback={children} view={(props: import("react").ComponentProps<typeof RecurringView>) => <RecurringShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function RecurringShown(props: import("react").ComponentProps<typeof RecurringView>) {
  return <RecurringView {...useWaitingItems(props, applyRecurring)} />;
}
