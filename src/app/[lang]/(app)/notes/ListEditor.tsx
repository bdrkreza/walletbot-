"use client";

import LineInput from "@/components/LineInput";
import { Check, Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { bn, taka } from "@/lib/format";
import { itemsOf, listTotals, priceOf, writeItems, type ListItem } from "@/lib/note-list";

/**
 * A note shown as a shopping list: tick items off while buying, with each price and the totals.
 * It edits the note's text (one "- [ ] item" line each), so the note's own saving and undo apply.
 */
export default function ListEditor({ body, onChange }: { body: string; onChange: (body: string) => void }) {
  const t = useT();
  const lang = useLang();
  const items = itemsOf(body);
  const totals = listTotals(body);
  const box = useRef<HTMLUListElement>(null);
  // The row to put the cursor in once it is on screen (after Enter, a new item or a removal).
  const focusAt = useRef<number | null>(null);
  const setFocusAt = (i: number) => {
    focusAt.current = i;
  };

  // After each render: the row asked for is there now.
  useEffect(() => {
    if (focusAt.current === null) return;
    box.current?.querySelectorAll<HTMLTextAreaElement>("[data-item]")[focusAt.current]?.focus();
    focusAt.current = null;
  });

  const write = (next: ListItem[]) => onChange(writeItems(next));
  const change = (i: number, patch: Partial<ListItem>) => write(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const insertAfter = (i: number) => {
    write([...items.slice(0, i + 1), { done: false, text: "" }, ...items.slice(i + 1)]);
    setFocusAt(i + 1);
  };
  const remove = (i: number) => {
    const next = items.filter((_, j) => j !== i);
    write(next.length ? next : [{ done: false, text: "" }]);
    setFocusAt(Math.max(0, i - 1));
  };

  return (
    <div className="mt-4 flex flex-1 flex-col">
      <ul ref={box} className="space-y-0.5" aria-label={t("বাজারের তালিকা", "Shopping list")}>
        {items.map((item, i) => {
          const price = priceOf(item.text);
          return (
            <li key={i} className="group flex items-center gap-2.5 py-1">
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                aria-label={item.text.trim() ? t(`${item.text} কেনা হয়েছে`, `${item.text} bought`) : t("কেনা হয়েছে", "Bought")}
                onClick={() => change(i, { done: !item.done })}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition ${
                  item.done ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white hover:border-emerald-500"
                }`}
              >
                {item.done && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
              </button>
              <LineInput
                data-item
                value={item.text}
                maxLength={120}
                onChange={(e) => change(i, { text: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    insertAfter(i);
                  } else if (e.key === "Backspace" && !item.text && items.length > 1) {
                    e.preventDefault();
                    remove(i);
                  }
                }}
                aria-label={t(`আইটেম ${bn(i + 1, lang)}`, `Item ${i + 1}`)}
                placeholder={t("যেমন: চাল ৫ কেজি ৮০০", "e.g. Rice 5 kg 800")}
                className={`min-w-0 flex-1 bg-transparent text-base leading-relaxed placeholder:text-slate-300 focus:outline-hidden ${
                  item.done ? "text-slate-400 line-through" : "text-slate-800"
                }`}
              />
              {price !== null && (
                <span className={`font-num shrink-0 text-sm font-bold ${item.done ? "text-emerald-700" : "text-slate-500"}`}>{taka(price, lang)}</span>
              )}
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={item.text.trim() ? t(`${item.text} বাদ দিন`, `Remove ${item.text}`) : t("আইটেম বাদ দিন", "Remove item")}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => insertAfter(items.length - 1)}
        className="mt-1 inline-flex min-h-10 items-center gap-2 self-start rounded-xl px-1 text-sm font-bold text-emerald-700 hover:text-emerald-800"
      >
        <Plus className="h-4.5 w-4.5" aria-hidden="true" /> {t("আইটেম যোগ করুন", "Add item")}
      </button>

      {totals.items > 0 && (
        <div className="mt-auto pt-4">
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center" aria-live="polite">
            <p>
              <span className="block text-[11px] font-semibold text-slate-500">{t("কেনা হয়েছে", "Bought")}</span>
              <span className="font-num block text-sm font-extrabold text-emerald-700">{taka(totals.boughtTotal, lang)}</span>
              <span className="font-num block text-[10px] text-slate-400">
                {t(`${bn(totals.bought, lang)}/${bn(totals.items, lang)}টি`, `${totals.bought} of ${totals.items}`)}
              </span>
            </p>
            <p>
              <span className="block text-[11px] font-semibold text-slate-500">{t("বাকি", "Still to buy")}</span>
              <span className="font-num block text-sm font-extrabold text-amber-700">{taka(Math.max(0, totals.total - totals.boughtTotal), lang)}</span>
            </p>
            <p>
              <span className="block text-[11px] font-semibold text-slate-500">{t("মোট", "Total")}</span>
              <span className="font-num block text-sm font-extrabold text-slate-900">{taka(totals.total, lang)}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
