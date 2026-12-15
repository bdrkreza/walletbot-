"use client";

import Link from "next/link";
import { useActionState, useEffect, useEffectEvent, useRef, useState } from "react";
import ContactButton from "@/components/ContactButton";
import { useLang, useT } from "@/components/LangProvider";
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

const initial: DebtEditState = { message: "" };

const field =
  "h-12 w-full rounded-2xl border border-line bg-card px-4 outline-none focus:border-brand";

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
  const personRef = useRef<HTMLInputElement>(null);
  const inSheet = !!onDone;

  const done = useEffectEvent(() => onDone?.());
  useEffect(() => {
    if (state.ok) done();
  }, [state]);

  const chip = (on: boolean) =>
    `min-h-11 rounded-full px-4 text-sm font-semibold ${on ? "bg-brand text-white" : "border border-line bg-card text-foreground"}`;

  return (
    <form autoComplete="off" action={action} className={inSheet ? "flex flex-col gap-4 px-5 pt-4" : "flex flex-col gap-5"}>
      <input type="hidden" name="id" value={debt.id} />
      <input type="hidden" name="direction" value={direction} />
      <input type="hidden" name="wallet" value={wallet} />
      {inSheet && <input type="hidden" name="stay" value="1" />}

      <div role="group" aria-label={t("ধরন", "Type")} className="grid grid-cols-2 gap-2">
        {(
          [
            ["lent", t("ধার দিয়েছি", "I lent"), t("আমি পাব", "I'll receive")],
            ["borrowed", t("ধার নিয়েছি", "I borrowed"), t("আমি দেব", "I'll pay")],
          ] as const
        ).map(([value, label, hint]) => (
          <button
            key={value}
            type="button"
            aria-pressed={direction === value}
            onClick={() => setDirection(value)}
            className={`flex min-h-14 flex-col items-center justify-center rounded-3xl ${
              direction === value
                ? "bg-brand text-white"
                : "border border-line bg-card text-foreground"
            }`}
          >
            <span className="font-semibold">{label}</span>
            <span className="text-xs opacity-80">{hint}</span>
          </button>
        ))}
      </div>

      <div>
        <label htmlFor="amount" className="mb-1.5 block text-sm font-semibold">
          {t("টাকার অঙ্ক", "Amount")}
        </label>
        <div className="flex h-14 items-center rounded-2xl border border-line bg-card px-4 focus-within:border-brand">
          <span className="text-xl text-muted">৳</span>
          <input
            id="amount"
            name="amount"
            type="text"
            inputMode="decimal"
            defaultValue={debt.amount}
            placeholder="0"
            required
            className="ml-2 w-full bg-transparent text-2xl font-bold outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="person" className="mb-1.5 block text-sm font-semibold">
          {t("কার সাথে", "With whom")}
        </label>
        <div className="flex gap-2">
          <input
            ref={personRef}
            id="person"
            name="person"
            type="text"
            maxLength={60}
            defaultValue={debt.person}
            placeholder={t("যেমন: তানভীর হাসান", "e.g. Tanvir Hasan")}
            required
            className={field}
          />
          <ContactButton
            onPick={([n]) => {
              if (personRef.current) personRef.current.value = n;
            }}
            className="w-12 ring-1 ring-slate-200"
          />
        </div>
      </div>

      <div>
        <label htmlFor="note" className="mb-1.5 block text-sm font-semibold">
          {t("বিবরণ", "Note")}
        </label>
        <input
          id="note"
          name="note"
          type="text"
          maxLength={100}
          defaultValue={debt.note}
          placeholder={t("যেমন: বাসা ভাড়ার জন্য", "e.g. For house rent")}
          className={field}
        />
      </div>

      {/* The two dates side by side: when it was, and when it is to come back. */}
      <div>
        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0">
            <label htmlFor="date" className="mb-1.5 block text-sm font-semibold">
              {t("তারিখ", "Date")}
            </label>
            <input id="date" name="date" type="date" defaultValue={debt.date} required className={`${field} px-3`} />
          </div>
          <div className="min-w-0">
            <label htmlFor="dueOn" className="mb-1.5 block text-sm font-semibold">
              {t("ফেরতের তারিখ", "Pay-back date")}
            </label>
            <input id="dueOn" name="dueOn" type="date" defaultValue={debt.dueOn} className={`${field} px-3`} />
          </div>
        </div>
        <p className="mt-1.5 text-xs text-muted">{t("ফেরতের তারিখ দিলে সেদিন মনে করিয়ে দেওয়া হবে। না দিলেও চলে।", "With a pay-back date you get a reminder that day. It can be left empty.")}</p>
      </div>

      <div>
        <span id="wallet-label" className="mb-1.5 block text-sm font-semibold">
          {direction === "lent" ? t("কোন ওয়ালেট থেকে দিয়েছেন", "Lent from which wallet") : t("কোন ওয়ালেটে এসেছে", "Came into which wallet")}
        </span>
        <div role="radiogroup" aria-labelledby="wallet-label" className="flex flex-wrap gap-2" onKeyDown={(e) => radioKeys(e)}>
          {[...WALLETS.map((w) => [w.id as string, walletLabel(w, lang)] as const), ["", t("ওয়ালেটে নয়", "No wallet")] as const].map(([id, label]) => (
            <button
              key={id || "none"}
              type="button"
              role="radio"
              aria-checked={wallet === id}
              tabIndex={wallet === id ? 0 : -1}
              onClick={() => setWallet(id)}
              className={chip(wallet === id)}
            >
              {label}
            </button>
          ))}
        </div>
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
            ? "sticky bottom-0 -mx-5 grid grid-cols-2 gap-2 border-t border-slate-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
            : "grid grid-cols-2 gap-2"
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
