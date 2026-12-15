"use client";

import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useEffectEvent, useRef, useState } from "react";
import ContactButton from "@/components/ContactButton";
import { useLang, useT } from "@/components/LangProvider";
import { shortDate, todayDhaka } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { radioKeys } from "@/lib/radio-keys";
import { WALLETS, walletLabel } from "@/lib/wallets";
import { updateDebt, type DebtEditState } from "./actions";

export interface DebtDefaults {
  id: string;
  direction: "lent" | "borrowed";
  person: string;
  amount: number;
  note: string;
  date: string;
  dueOn: string;
  /** The wallet the money left or came into, or "" for none. */
  wallet: string;
}

/** The day so many days after a date, both as YYYY-MM-DD. */
const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** "১২ ডিসে ২০২৬" (or "12 Dec 2026"). */
const longDate = (date: string, lang: Lang) => `${shortDate(date, lang)} ${Number(date.slice(0, 4)).toLocaleString(lang === "en" ? "en-IN" : "bn-BD", { useGrouping: false })}`;

const initial: DebtEditState = { message: "" };

// A field is one box with its small label inside, above what is typed: half the height of a
// label over a box, so the whole form fits above the keyboard.
const box =
  "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
const boxLabel = "text-xs text-muted";
const boxInput = "w-full min-w-0 bg-transparent font-semibold outline-none";

/**
 * The form to change a due. On its own page it goes back to the dues when saved. In a sheet over
 * the dues (`onDone` given) it stays where it is: the sheet closes and the list under it is fresh,
 * so the place in the list is not lost. There its two buttons stay at the bottom of the sheet.
 */
export default function EditDebtForm({ debt, onDone, onCancel }: { debt: DebtDefaults; onDone?: () => void; onCancel?: () => void }) {
  const t = useT();
  const lang = useLang();
  const [state, action, pending] = useActionState(updateDebt, initial);
  const [direction, setDirection] = useState(debt.direction);
  const [wallet, setWallet] = useState(debt.wallet);
  const [date, setDate] = useState(debt.date);
  const [dueOn, setDueOn] = useState(debt.dueOn);
  const [today] = useState(todayDhaka);
  const personRef = useRef<HTMLInputElement>(null);
  const inSheet = !!onDone;

  const done = useEffectEvent(() => onDone?.());
  useEffect(() => {
    if (state.ok) done();
  }, [state]);

  // None, tomorrow, a week on; and the day picked, when it is none of those.
  const dueChoices: [string, string][] = [
    ["", t("নেই", "None")],
    [addDays(today, 1), t("কাল", "Tomorrow")],
    [addDays(today, 7), t("৭ দিন পর", "In 7 days")],
  ];
  if (!dueChoices.some(([v]) => v === dueOn)) dueChoices.push([dueOn, shortDate(dueOn, lang)]);

  return (
    <form autoComplete="off" action={action} className={inSheet ? "flex flex-col gap-2.5 px-5 pt-4" : "flex flex-col gap-2.5"}>
      <input type="hidden" name="id" value={debt.id} />
      <input type="hidden" name="direction" value={direction} />
      <input type="hidden" name="wallet" value={wallet} />
      <input type="hidden" name="dueOn" value={dueOn} />
      {inSheet && <input type="hidden" name="stay" value="1" />}

      <div role="group" aria-label={t("ধরন", "Type")} className="grid grid-cols-2 gap-2">
        {(
          [
            ["lent", t("ধার দিয়েছি", "I lent")],
            ["borrowed", t("ধার নিয়েছি", "I borrowed")],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={direction === value}
            onClick={() => setDirection(value)}
            className={`min-h-11 rounded-2xl font-bold ${
              direction === value ? "bg-brand text-white" : "border border-line bg-card text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className={box}>
          <label htmlFor="amount" className={boxLabel}>
            {t("টাকার অঙ্ক (৳)", "Amount (৳)")}
          </label>
          <input id="amount" name="amount" type="text" inputMode="decimal" defaultValue={debt.amount} placeholder="0" required className={boxInput} />
        </div>
        {/* The contacts button sits inside the name's box, where the phone has one. */}
        <div className="flex h-14 min-w-0 items-center rounded-2xl border border-line bg-card pl-3 focus-within:border-brand">
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <label htmlFor="person" className={boxLabel}>
              {t("কার সাথে", "With whom")}
            </label>
            <input
              ref={personRef}
              id="person"
              name="person"
              type="text"
              maxLength={60}
              defaultValue={debt.person}
              placeholder={t("নাম", "Name")}
              required
              className={boxInput}
            />
          </div>
          <ContactButton
            onPick={([n]) => {
              if (personRef.current) personRef.current.value = n;
            }}
            className="h-11 w-11"
          />
        </div>
      </div>

      <div className={box}>
        <label htmlFor="note" className={boxLabel}>
          {t("বিবরণ", "Note")}
        </label>
        <input
          id="note"
          name="note"
          type="text"
          maxLength={100}
          defaultValue={debt.note}
          placeholder={t("যেমন: বাসা ভাড়ার জন্য", "e.g. For house rent")}
          className={boxInput}
        />
      </div>

      {/* The day is written in the app's own language ("১২ ডিসে ২০২৬"); the phone's date field
          would show it its own way (12/12/2026). That field lies unseen over the box, so a tap
          anywhere on it still opens the phone's calendar. */}
      <div className={`${box} relative`}>
        <label htmlFor="date" className={boxLabel}>
          {t("তারিখ", "Date")}
        </label>
        <span aria-hidden="true" className="flex items-center justify-between font-semibold">
          {date ? longDate(date, lang) : t("তারিখ বাছুন", "Pick a date")}
          <CalendarDays className="h-4.5 w-4.5 text-slate-500" />
        </span>
        <input
          id="date"
          name="date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          onClick={(e) => e.currentTarget.showPicker?.()}
          required
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>

      {/* When it is to come back (a reminder that day): the usual answers are one tap, and the
          calendar is there for any other day, which then shows as a chip of its own. */}
      <div>
        <span id="due-label" className="mb-1.5 block text-xs font-semibold text-slate-600">
          {t("ফেরতের তারিখ", "Pay-back date")}
        </span>
        <div className="flex items-center gap-1.5">
          <div role="radiogroup" aria-labelledby="due-label" className="flex min-w-0 flex-wrap gap-1.5" onKeyDown={(e) => radioKeys(e)}>
            {dueChoices.map(([value, label]) => (
              <button
                key={value || "none"}
                type="button"
                role="radio"
                aria-checked={dueOn === value}
                tabIndex={dueOn === value ? 0 : -1}
                onClick={() => setDueOn(value)}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${
                  dueOn === value ? "border-brand bg-emerald-50 text-emerald-800" : "border-line bg-card text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-slate-600 focus-within:border-brand">
            <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
            <input
              type="date"
              aria-label={t("অন্য তারিখ বাছুন", "Pick another date")}
              value={dueOn}
              onChange={(e) => setDueOn(e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </span>
        </div>
      </div>

      {/* The wallets in one track, the picked one raised: one row however many there are. */}
      <div
        role="radiogroup"
        aria-label={direction === "lent" ? t("কোন ওয়ালেট থেকে দিয়েছেন", "Lent from which wallet") : t("কোন ওয়ালেটে এসেছে", "Came into which wallet")}
        className="grid grid-cols-5 gap-1 rounded-2xl bg-slate-100 p-1"
        onKeyDown={(e) => radioKeys(e)}
      >
        {[...WALLETS.map((w) => [w.id as string, walletLabel(w, lang), ""] as const), ["", t("নয়", "None"), t("ওয়ালেটে নয়", "No wallet")] as const].map(([id, label, full]) => (
          <button
            key={id || "none"}
            type="button"
            role="radio"
            aria-checked={wallet === id}
            aria-label={full || undefined}
            tabIndex={wallet === id ? 0 : -1}
            onClick={() => setWallet(id)}
            className={`min-h-11 truncate rounded-xl px-1 text-sm ${wallet === id ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {state.message && (
        <p role="alert" className="text-sm font-semibold text-[#c2432b]">
          {state.message}
        </p>
      )}

      <div
        {...(inSheet ? { "data-sheet-footer": true } : {})}
        className={
          inSheet
            ? "sticky bottom-0 -mx-5 mt-1.5 grid grid-cols-2 gap-2 border-t border-slate-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
            : "mt-2.5 grid grid-cols-2 gap-2"
        }
      >
        {onCancel ? (
          <button type="button" onClick={onCancel} className="min-h-12 rounded-full border border-line bg-card font-semibold">
            {t("বাতিল", "Cancel")}
          </button>
        ) : (
          <Link href="/dues" className="flex min-h-12 items-center justify-center rounded-full border border-line bg-card font-semibold">
            {t("বাতিল", "Cancel")}
          </Link>
        )}
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 rounded-full bg-brand font-bold text-white disabled:opacity-60"
        >
          {pending ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
        </button>
      </div>
    </form>
  );
}
