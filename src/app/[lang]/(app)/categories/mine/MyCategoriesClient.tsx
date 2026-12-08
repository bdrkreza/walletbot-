"use client";

import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useCatalog, useForgetCategory } from "@/components/CatalogProvider";
import CategoryForm from "@/components/CategoryForm";
import CatIcon from "@/components/CatIcon";
import { useLang, useT } from "@/components/LangProvider";
import { Modal } from "@/components/Sheet";
import { nameIn, type CustomCategory, type Kind } from "@/lib/categories";
import { bn, money } from "@/lib/format";
import { deleteCategory } from "../actions";

export interface Usage {
  count: number;
  total: number;
}

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";

/** The user's own categories: change or delete them, or make another. */
export default function MyCategoriesClient({
  usage,
  budgets,
}: {
  usage: Record<string, Usage>;
  /** Each category's monthly limit, by id. */
  budgets: Record<string, number | null>;
}) {
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const [editing, setEditing] = useState<CustomCategory | null>(null);
  const [making, setMaking] = useState<Kind | null>(null);
  const [deleting, setDeleting] = useState<CustomCategory | null>(null);

  const list = catalog.custom;
  const line = (c: CustomCategory) => {
    const u = usage[c.id];
    return [
      nameIn(catalog.groupOf(c.name)?.name ?? "", lang),
      c.kind === "income" ? t("আয়", "Income") : null,
      u
        ? t(`${bn(u.count)}টি হিসাব`, `${bn(u.count, lang)} ${u.count === 1 ? "entry" : "entries"}`)
        : t("এখনো হিসাব নেই", "No entries yet"),
      c.subs.length ? t(`${bn(c.subs.length)}টি ধরন`, `${bn(c.subs.length, lang)} ${c.subs.length === 1 ? "type" : "types"}`) : null,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  return (
    <div className="space-y-4 px-4 pb-6 pt-3.5">
      <div className="flex items-center gap-3">
        <Link
          href="/categories"
          aria-label={t("খাতসমূহে ফিরে যান", "Back to categories")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700"
        >
          <ArrowLeft className="h-4.5 w-4.5" />
        </Link>
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">{t("নিজের খাত", "My categories")}</h2>
          <p className="text-[11px] text-slate-500">
            {list.length
              ? t(
                  `আপনার বানানো ${bn(list.length)}টি খাত`,
                  `${bn(list.length, lang)} ${list.length === 1 ? "category" : "categories"} you made`,
                )
              : t("এখনো কোনো খাত বানাননি", "You haven't made any categories yet")}
          </p>
        </div>
      </div>

      {list.length > 0 && (
        <section className={`${CARD} divide-y divide-slate-100 px-4`}>
          {list.map((c) => (
            <div key={c.id} className="flex items-center gap-3 py-3">
              <CatIcon name={c.name} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{c.name}</p>
                <p className="truncate text-[11px] text-slate-500">{line(c)}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(c)}
                aria-label={t(`${c.name} বদলান`, `Edit ${c.name}`)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setDeleting(c)}
                aria-label={t(`${c.name} মুছুন`, `Delete ${c.name}`)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </section>
      )}

      <div className="grid grid-cols-2 gap-2">
        {(["expense", "income"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setMaking(k)}
            className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/50 py-3 text-sm font-bold text-emerald-700 transition hover:border-emerald-400"
          >
            <Plus className="h-4.5 w-4.5" strokeWidth={2.4} />
            {k === "expense" ? t("ব্যয়ের খাত", "Expense category") : t("আয়ের খাত", "Income category")}
          </button>
        ))}
      </div>
      <p className="text-center text-[11px] text-slate-500">
        {t(
          "অ্যাপের দেওয়া খাত মোছা যায় না, শুধু নিজের বানানো খাত মোছা যায়",
          "Built-in categories can't be deleted, only the ones you made",
        )}
      </p>

      {(editing || making) && (
        <CategoryForm
          key={editing?.id ?? making!}
          kind={editing?.kind ?? making!}
          initial={editing ?? undefined}
          onClose={() => {
            setEditing(null);
            setMaking(null);
          }}
          onSaved={(_, message) => {
            setEditing(null);
            setMaking(null);
            toast(message);
          }}
        />
      )}

      {deleting && (
        <DeleteDialog
          category={deleting}
          usage={usage[deleting.id]}
          budget={budgets[deleting.id] ?? null}
          onClose={() => setDeleting(null)}
          onDone={(message) => {
            setDeleting(null);
            toast(message);
          }}
        />
      )}
    </div>
  );
}

/** "Delete X?": where its transactions go, and what goes with it. */
function DeleteDialog({
  category: c,
  usage,
  budget,
  onClose,
  onDone,
}: {
  category: CustomCategory;
  usage?: Usage;
  budget: number | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const forget = useForgetCategory();
  const fallback = c.kind === "income" ? "অন্যান্য আয়" : "অন্যান্য";
  const others = catalog.names(c.kind).filter((n) => n !== c.name && n !== fallback);
  const [target, setTarget] = useState(fallback);
  const [other, setOther] = useState(others[0] ?? fallback);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const moveTo = target === fallback ? fallback : other;

  function remove() {
    setError("");
    startTransition(async () => {
      const res = await deleteCategory(c.id, moveTo);
      if (res.ok) {
        forget(c.id);
        onDone(res.message);
      } else setError(res.message);
    });
  }

  const option = (on: boolean) =>
    `flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition ${
      on ? "border-2 border-emerald-600 bg-emerald-50 text-emerald-900" : "border border-slate-200 text-slate-700"
    }`;
  const dot = (on: boolean) =>
    `h-4.5 w-4.5 shrink-0 rounded-full ${on ? "border-[5px] border-emerald-600 bg-white" : "border-2 border-slate-300"}`;

  return (
    <Modal label={t(`${c.name} মুছবেন?`, `Delete ${c.name}?`)} onClose={() => !pending && onClose()}>
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <CatIcon name={c.name} size="xl" />
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">{t(`${c.name} মুছবেন?`, `Delete ${c.name}?`)}</h3>
            <p className="text-xs text-slate-500">
              {usage ? (
                lang === "en" ? (
                  <>
                    It has <b className="font-num">{bn(usage.count, lang)}</b> {usage.count === 1 ? "entry" : "entries"}, totalling{" "}
                    <b className="font-num">{money(usage.total)}</b>
                  </>
                ) : (
                  <>
                    এই খাতে <b className="font-num">{bn(usage.count)}</b>টি হিসাব আছে, মোট <b className="font-num">{money(usage.total)}</b>
                  </>
                )
              ) : (
                t("এই খাতে কোনো হিসাব নেই", "It has no entries")
              )}
            </p>
          </div>
        </div>

        {usage && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-xs font-bold text-slate-700">{t("হিসাবগুলো কোথায় যাবে?", "Where should the entries go?")}</legend>
            <button type="button" aria-pressed={target === fallback} onClick={() => setTarget(fallback)} className={option(target === fallback)}>
              <span className={dot(target === fallback)} aria-hidden="true" />
              {t(`${fallback} খাতে`, `To ${nameIn(fallback, lang)}`)}
            </button>
            {others.length > 0 && (
              <div className={option(target !== fallback)}>
                <button
                  type="button"
                  aria-pressed={target !== fallback}
                  onClick={() => setTarget("other")}
                  className="flex shrink-0 items-center gap-2.5"
                >
                  <span className={dot(target !== fallback)} aria-hidden="true" />
                  {t("অন্য খাতে", "To another")}
                </button>
                <select
                  aria-label={t("কোন খাতে যাবে", "Category to move to")}
                  value={other}
                  onFocus={() => setTarget("other")}
                  onChange={(e) => {
                    setOther(e.target.value);
                    setTarget("other");
                  }}
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm font-semibold outline-none focus:border-emerald-500"
                >
                  {others.map((n) => (
                    <option key={n} value={n}>
                      {nameIn(n, lang)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </fieldset>
        )}

        {(budget || c.subs.length > 0) && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
            {lang === "en" ? (
              <>
                {budget ? (
                  <>
                    Its budget limit of <b className="font-num">{money(budget)}</b>
                  </>
                ) : null}
                {budget && c.subs.length ? " and " : ""}
                {c.subs.length ? `${budget ? "its " : "Its "}${bn(c.subs.length, lang)} ${c.subs.length === 1 ? "type" : "types"}` : ""} will
                also be deleted. No entries will be lost.
              </>
            ) : (
              <>
                {budget ? (
                  <>
                    এই খাতের বাজেট সীমা <b className="font-num">{money(budget)}</b>
                  </>
                ) : null}
                {budget && c.subs.length ? " আর " : ""}
                {c.subs.length ? `${bn(c.subs.length)}টি ধরন` : ""}ও মুছে যাবে। কোনো হিসাব হারাবে না।
              </>
            )}
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="flex-1 rounded-2xl bg-slate-100 py-3 text-sm font-bold text-slate-700 disabled:opacity-60"
          >
            {t("বাতিল", "Cancel")}
          </button>
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            className="flex-[1.4] rounded-2xl bg-rose-600 py-3 text-sm font-bold text-white transition hover:bg-rose-700 disabled:opacity-60"
          >
            {pending ? t("মুছছি…", "Deleting…") : t("মুছে ফেলুন", "Delete")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
