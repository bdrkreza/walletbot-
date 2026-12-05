"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { updateDebt, type DebtEditState } from "./actions";

export interface DebtDefaults {
  id: string;
  direction: "lent" | "borrowed";
  person: string;
  amount: number;
  note: string;
  date: string;
}

const initial: DebtEditState = { message: "" };

const field =
  "h-12 w-full rounded-2xl border border-line bg-card px-4 outline-none focus:border-brand";

export default function EditDebtForm({ debt }: { debt: DebtDefaults }) {
  const [state, action, pending] = useActionState(updateDebt, initial);
  const [direction, setDirection] = useState(debt.direction);

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={debt.id} />
      <input type="hidden" name="direction" value={direction} />

      <div role="group" aria-label="ধরন" className="grid grid-cols-2 gap-2">
        {(
          [
            ["lent", "ধার দিয়েছি", "আমি পাব"],
            ["borrowed", "ধার নিয়েছি", "আমি দেব"],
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
          কার সাথে
        </label>
        <input
          id="person"
          name="person"
          type="text"
          maxLength={60}
          defaultValue={debt.person}
          required
          className={field}
        />
      </div>

      <div>
        <label htmlFor="amount" className="mb-1.5 block text-sm font-semibold">
          টাকার অঙ্ক
        </label>
        <div className="flex h-14 items-center rounded-2xl border border-line bg-card px-4 focus-within:border-brand">
          <span className="text-xl text-muted">৳</span>
          <input
            id="amount"
            name="amount"
            type="text"
            inputMode="decimal"
            defaultValue={debt.amount}
            required
            className="ml-2 w-full bg-transparent text-2xl font-bold outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="note" className="mb-1.5 block text-sm font-semibold">
          বিবরণ
        </label>
        <input
          id="note"
          name="note"
          type="text"
          maxLength={100}
          defaultValue={debt.note}
          placeholder="যেমন: বাসা ভাড়ার জন্য"
          className={field}
        />
      </div>

      <div>
        <label htmlFor="date" className="mb-1.5 block text-sm font-semibold">
          তারিখ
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

      {state.message && (
        <p role="alert" className="text-sm font-semibold text-[#c2432b]">
          {state.message}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link
          href={`/entries?m=${debt.date.slice(0, 7)}`}
          className="flex min-h-12 items-center justify-center rounded-full border border-line bg-card font-semibold"
        >
          বাতিল
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 rounded-full bg-brand font-bold text-white disabled:opacity-60"
        >
          {pending ? "সেভ হচ্ছে…" : "সেভ করুন"}
        </button>
      </div>
    </form>
  );
}
