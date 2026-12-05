"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/categories";
import { updateTransaction, type EditState } from "./actions";

export interface EditDefaults {
  id: string;
  kind: "expense" | "income";
  amount: number;
  note: string;
  date: string;
  category: string;
}

const initial: EditState = { message: "" };

const field =
  "h-12 w-full rounded-2xl border border-line bg-card px-4 outline-none focus:border-brand";

export default function EditForm({ tx }: { tx: EditDefaults }) {
  const [state, action, pending] = useActionState(updateTransaction, initial);
  const [kind, setKind] = useState(tx.kind);
  const [category, setCategory] = useState(tx.category);

  const list: readonly string[] = kind === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  // A category outside the standard lists stays selectable only for its own original kind.
  const options =
    kind === tx.kind && tx.category && !list.includes(tx.category)
      ? [tx.category, ...list]
      : list;

  function chooseKind(next: "expense" | "income") {
    setKind(next);
    const nextList: readonly string[] =
      next === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    if (!nextList.includes(category) && !(next === tx.kind && category === tx.category)) {
      setCategory(nextList[0]);
    }
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={tx.id} />
      <input type="hidden" name="kind" value={kind} />

      <div role="group" aria-label="ধরন" className="grid grid-cols-2 gap-2">
        {(
          [
            ["expense", "খরচ"],
            ["income", "আয়"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => chooseKind(value)}
            className={`min-h-12 rounded-full font-semibold ${
              kind === value
                ? "bg-brand text-white"
                : "border border-line bg-card text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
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
            defaultValue={tx.amount}
            required
            className="ml-2 w-full bg-transparent text-2xl font-bold outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="category" className="mb-1.5 block text-sm font-semibold">
          ক্যাটাগরি
        </label>
        <select
          id="category"
          name="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={field}
        >
          {options.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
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
          defaultValue={tx.note}
          placeholder="যেমন: রিকশা ভাড়া"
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
          defaultValue={tx.date}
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
          href={`/entries?m=${tx.date.slice(0, 7)}`}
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
