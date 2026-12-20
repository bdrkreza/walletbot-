"use client";

import { ArrowDownLeft, ArrowUpRight, Bell, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useEffectEvent, useRef, useState } from "react";
import ContactButton from "@/components/ContactButton";
import { useLang, useT } from "@/components/LangProvider";
import { parseAmountInput } from "@/lib/budget";
import { isDate, shortDate } from "@/lib/format";
import type { DebtSet } from "../../entry-actions";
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
export default function EditDebtForm({
  debt,
  onDone,
  onCancel,
  onOffline,
  keepAlways = false,
}: {
  debt: DebtDefaults;
  onDone?: () => void;
  onCancel?: () => void;
  /**
   * Without a connection: given the change, keeps it to make once back online; true when kept
   * (the form is done), false to send it to the server as usual.
   */
  onOffline?: (set: DebtSet) => boolean;
  /** Kept through onOffline online too: a due made on this phone that the server doesn't have yet. */
  keepAlways?: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const [state, action, pending] = useActionState(updateDebt, initial);
  /** What is wrong with the form, found on the phone (offline: the server can't say). */
  const [offlineError, setOfflineError] = useState("");
  const message = offlineError || state.message;

  // Offline, the change is checked here as the server would, then kept (onOffline).
  function submit(form: FormData) {
    setOfflineError("");
    if (!onOffline || (navigator.onLine && !keepAlways)) return action(form);
    const text = (key: string) => {
      const v = form.get(key);
      return typeof v === "string" ? v : "";
    };
    const person = text("person").trim().slice(0, 60);
    const amount = parseAmountInput(text("amount"));
    const date = text("date");
    const dueOn = text("dueOn");
    if (!person) return setOfflineError(t("কার সাথে ধার, নামটি লিখুন।", "Enter the person's name."));
    if (amount === null || Number.isNaN(amount) || amount < 0.005 || amount >= 1e9) {
      return setOfflineError(t("টাকার অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।", "Enter a valid amount, numbers only."));
    }
    if (!isDate(date)) return setOfflineError(t("তারিখটি ঠিক নয়।", "Enter a valid date."));
    if (dueOn && !isDate(dueOn)) return setOfflineError(t("ফেরতের তারিখটি ঠিক নয়।", "Enter a valid pay-back date."));
    const set: DebtSet = {
      direction,
      person,
      amount,
      note: text("note").trim().slice(0, 100),
      occurred_on: date,
      due_on: dueOn || null,
      wallet: wallet || null,
    };
    if (!onOffline(set)) action(form);
  }
  const [direction, setDirection] = useState(debt.direction);
  const [wallet, setWallet] = useState(debt.wallet);
  const [date, setDate] = useState(debt.date);
  const [dueOn, setDueOn] = useState(debt.dueOn);
  const personRef = useRef<HTMLInputElement>(null);
  const inSheet = !!onDone;

  const done = useEffectEvent(() => onDone?.());
  useEffect(() => {
    if (state.ok) done();
  }, [state]);

  return (
    <form autoComplete="off" action={submit} className={inSheet ? "flex flex-col gap-2.5 px-5 pt-4" : "flex flex-col gap-2.5"}>
      <input type="hidden" name="id" value={debt.id} />
      <input type="hidden" name="direction" value={direction} />
      <input type="hidden" name="wallet" value={wallet} />
      {inSheet && <input type="hidden" name="stay" value="1" />}

      {/* Lent or borrowed, in one track like the wallets below: the picked side tinted in its own
          colour (light green for money to come, light red for money owed, as on the dues screen),
          with an arrow for which way the money went. */}
      <div role="group" aria-label={t("ধরন", "Type")} className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
        {(
          [
            ["lent", t("ধার দিয়েছি", "I lent"), ArrowUpRight],
            ["borrowed", t("ধার নিয়েছি", "I borrowed"), ArrowDownLeft],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={direction === value}
            onClick={() => setDirection(value)}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm ${
              direction === value ? `${value === "lent" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"} font-bold shadow-sm` : "font-semibold text-slate-600"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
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
            add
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

      {/* The two dates side by side: when it was, and when it is to come back (a reminder that
          day, so a bell). Each is written in the app's own language ("১২ ডিসে ২০২৬"); the phone's
          date field would show it its own way (12/12/2026). That field lies unseen over the box,
          so a tap anywhere on it still opens the phone's calendar. */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["date", t("তারিখ", "Date"), date, setDate, CalendarDays, true],
            ["dueOn", t("ফেরতের তারিখ", "Pay-back date"), dueOn, setDueOn, Bell, false],
          ] as const
        ).map(([id, label, value, set, Icon, required]) => (
          <div key={id} className="relative flex h-14 min-w-0 items-center gap-2 rounded-2xl border border-line bg-card px-3 focus-within:border-brand">
            <Icon className="h-4.5 w-4.5 shrink-0 text-slate-500" aria-hidden="true" />
            <div className="flex min-w-0 flex-col justify-center">
              <label htmlFor={id} className={boxLabel}>
                {label}
              </label>
              <span aria-hidden="true" className={`truncate font-semibold ${value ? "" : "text-slate-500"}`}>
                {value ? longDate(value, lang) : t("নেই", "None")}
              </span>
            </div>
            <input
              id={id}
              name={id}
              type="date"
              value={value}
              onChange={(e) => set(e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
              required={required}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
        ))}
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

      {message && (
        <p role="alert" className="text-sm font-semibold text-[#c2432b]">
          {message}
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
