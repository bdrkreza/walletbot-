"use client";

import LineInput from "@/components/LineInput";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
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
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const [state, action, pending] = useActionState(updateTransaction, initial);
  const [kind, setKind] = useState(tx.kind);
  const [category, setCategory] = useState(tx.category);

  const list = catalog.names(kind);
  // A category outside the standard lists stays selectable only for its own original kind.
  const options =
    kind === tx.kind && tx.category && !list.includes(tx.category)
      ? [tx.category, ...list]
      : list;

  function chooseKind(next: "expense" | "income") {
    setKind(next);
    const nextList: readonly string[] =
      catalog.names(next);
    if (!nextList.includes(category) && !(next === tx.kind && category === tx.category)) {
      setCategory(nextList[0]);
    }
  }

  return (
    <form autoComplete="off" action={action} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={tx.id} />
      <input type="hidden" name="kind" value={kind} />

      <div role="group" aria-label={t("ধরন", "Type")} className="grid grid-cols-2 gap-2">
        {(
          [
            ["expense", t("খরচ", "Expense")],
            ["income", t("আয়", "Income")],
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
          {t("টাকার অঙ্ক", "Amount")}
        </label>
        <div className="flex h-14 items-center rounded-2xl border border-line bg-card px-4 focus-within:border-brand">
          <span className="text-xl text-muted">৳</span>
          <LineInput
            id="amount"
            name="amount"
            inputMode="decimal"
            defaultValue={tx.amount}
            placeholder="0"
            required
            className="ml-2 w-full bg-transparent text-2xl font-bold outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="category" className="mb-1.5 block text-sm font-semibold">
          {t("ক্যাটাগরি", "Category")}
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
              {nameIn(c, lang)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="note" className="mb-1.5 block text-sm font-semibold">
          {t("বিবরণ", "Note")}
        </label>
        <LineInput
          id="note"
          name="note"
          maxLength={100}
          defaultValue={tx.note}
          placeholder={t("যেমন: রিকশা ভাড়া", "e.g. Rickshaw fare")}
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
          href={`/?m=${tx.date.slice(0, 7)}`}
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
