"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import ContactButton from "@/components/ContactButton";
import { useLang, useT } from "@/components/LangProvider";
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

export default function EditDebtForm({ debt }: { debt: DebtDefaults }) {
  const t = useT();
  const lang = useLang();
  const [state, action, pending] = useActionState(updateDebt, initial);
  const [direction, setDirection] = useState(debt.direction);
  const personRef = useRef<HTMLInputElement>(null);

  return (
    <form autoComplete="off" action={action} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={debt.id} />
      <input type="hidden" name="direction" value={direction} />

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

      <div>
        <label htmlFor="date" className="mb-1.5 block text-sm font-semibold">
          {t("তারিখ", "Date")}
        </label>
        <input
          id="date"
          name="date"
          type="date"
          defaultValue={debt.date}
          required
          className={field}
        />
      </div>

      <div>
        <label htmlFor="wallet" className="mb-1.5 block text-sm font-semibold">
          {direction === "lent" ? t("কোন ওয়ালেট থেকে দিয়েছেন", "Lent from which wallet") : t("কোন ওয়ালেটে এসেছে", "Came into which wallet")}
        </label>
        <select id="wallet" name="wallet" defaultValue={debt.wallet} className={field}>
          {WALLETS.map((w) => (
            <option key={w.id} value={w.id}>
              {walletLabel(w, lang)}
            </option>
          ))}
          <option value="">{t("ওয়ালেটে নয়", "No wallet")}</option>
        </select>
      </div>

      <div>
        <label htmlFor="dueOn" className="mb-1.5 block text-sm font-semibold">
          {t("ফেরতের তারিখ (রিমাইন্ডারের জন্য)", "Pay-back date (for a reminder)")}
        </label>
        <input id="dueOn" name="dueOn" type="date" defaultValue={debt.dueOn} className={field} />
      </div>

      {state.message && (
        <p role="alert" className="text-sm font-semibold text-[#c2432b]">
          {state.message}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/dues"
          className="flex min-h-12 items-center justify-center rounded-full border border-line bg-card font-semibold"
        >
          {t("বাতিল", "Cancel")}
        </Link>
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
