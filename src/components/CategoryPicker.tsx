"use client";

import { ArrowRight, Check, Plus, Search, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useState, useTransition, type ReactNode } from "react";
import { createCategory } from "@/app/(app)/categories/actions";
import { bn } from "@/lib/format";
import {
  CUSTOM_COLORS,
  suggestLook,
  type CategoryDef,
  type CategoryGroup,
  type CustomCategory,
  type Kind,
} from "@/lib/categories";
import { useAddToCatalog, useCatalog } from "./CatalogProvider";
import CategoryForm from "./CategoryForm";
import CatIcon, { LookIcon } from "./CatIcon";
import { Sheet } from "./Sheet";

/* ---------- Pieces shared with the /categories page ---------- */

export function GroupHeader({
  group,
  aside,
}: {
  group: CategoryGroup;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <span
        className={`h-2.5 w-2.5 shrink-0 rounded-[4px] ${group.dot}`}
        aria-hidden="true"
      />
      <h4 className="shrink-0 text-xs font-bold text-slate-800">
        {group.name}
      </h4>
      <span className="h-px flex-1 bg-slate-200/80" aria-hidden="true" />
      {aside ?? (
        <span className="font-num rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
          {bn(group.categories.length)}
        </span>
      )}
    </div>
  );
}

/**
 * A category in a service grid: a round icon with its name and a line under it.
 * Renders a link when given href.
 */
export function CategoryTile({
  name,
  line,
  selected = false,
  dim = false,
  href,
  onClick,
  label,
}: {
  name: string;
  line: ReactNode;
  selected?: boolean;
  dim?: boolean;
  href?: string;
  onClick?: () => void;
  label?: string;
}) {
  const cls = `group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-1 text-center transition ${
    dim && !selected ? "opacity-55 hover:opacity-100" : ""
  }`;
  const body = (
    <>
      <span
        className={`relative rounded-full p-0.5 ring-2 transition group-hover:scale-105 group-active:scale-95 ${
          selected ? "ring-emerald-500" : "ring-transparent"
        }`}
      >
        <CatIcon name={name} size="round" />
        {selected && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-white">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
        )}
      </span>
      <span className={`line-clamp-2 text-[11px] font-semibold leading-tight ${selected ? "text-emerald-700" : "text-slate-700"}`}>
        {name}
      </span>
      <span className={`font-num -mt-1 w-full truncate text-[10px] ${selected ? "font-semibold text-emerald-700" : "text-slate-400"}`}>
        {line}
      </span>
    </>
  );
  if (href)
    return (
      <Link href={href} className={cls} aria-label={label}>
        {body}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} aria-label={label} className={cls}>
      {body}
    </button>
  );
}

/** Columns in a category grid. */
export const GRID_COLS = 4;

/** Splits a list into the grid's rows. */
export const rowsOf = <T,>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / GRID_COLS) }, (_, i) => list.slice(i * GRID_COLS, (i + 1) * GRID_COLS));

/** "+ নতুন খাত": a dashed round tile at the end of a group. */
export function NewCategoryTile({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-1 text-center"
    >
      <span className="rounded-full p-0.5">
        <span className="flex h-13 w-13 items-center justify-center rounded-full border-2 border-dashed border-emerald-200 bg-emerald-50/50 text-emerald-600 transition group-hover:scale-105 group-hover:border-emerald-400 group-active:scale-95">
          <Plus className="h-6 w-6" strokeWidth={2.2} />
        </span>
      </span>
      <span className="text-[11px] font-semibold leading-tight text-emerald-700">নতুন খাত</span>
      <span className="-mt-1 text-[10px] text-slate-400">নিজে বানান</span>
    </button>
  );
}

export const typesLine = (c: CategoryDef) =>
  c.subs.length ? `${bn(c.subs.length)}টি ধরন` : c.customId ? "নিজের খাত" : "ধরন নেই";

/* ---------- The picker ---------- */

export default function CategoryPicker({
  kind,
  category,
  sub,
  onDone,
  onClose,
}: {
  kind: Kind;
  category: string;
  sub: string | null;
  onDone: (category: string, sub: string | null) => void;
  onClose: () => void;
}) {
  const catalog = useCatalog();
  const addToCatalog = useAddToCatalog();
  const [cat, setCat] = useState(category);
  const [type, setType] = useState<string | null>(sub);
  // The category whose types are showing.
  const [open, setOpen] = useState<string | null>(
    catalog.categoryDef(category)?.subs.length ? category : null,
  );
  const [query, setQuery] = useState("");
  // The new-category form, with the name and group it starts from.
  const [form, setForm] = useState<{ name: string; group?: string } | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const hits = catalog.searchCategories(query, kind);
  const group = catalog.groupOf(cat);
  const wanted = query.trim();
  // Offer a new category for the search unless one already has that name.
  const canMake = wanted.length > 0 && !catalog.all.some((c) => c.name === wanted);
  const look = suggestLook(wanted, kind);

  function choose(c: CustomCategory) {
    setCat(c.name);
    setType(null);
    setOpen(c.subs.length ? c.name : null);
    setQuery("");
    setForm(null);
  }

  /** Makes the searched-for category with its suggested look, and picks it. */
  function makeNow() {
    setError("");
    startTransition(async () => {
      const res = await createCategory({ name: wanted, kind, ...look, subs: [] });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      addToCatalog(res.category);
      choose(res.category);
    });
  }

  function tap(name: string) {
    if (name !== cat) {
      setCat(name);
      setType(null);
      setOpen(name);
    } else {
      setOpen(open === name ? null : name);
    }
  }

  return (
    <Sheet
      title="খাত বেছে নিন"
      onClose={onClose}
      overlay={
        form && (
          <CategoryForm
            kind={kind}
            name={form.name}
            group={form.group}
            onClose={() => setForm(null)}
            onSaved={(c) => choose(c)}
          />
        )
      }
    >
      <div className="space-y-4 px-5 pb-4 pt-3">
        <p className="-mt-1 text-[11px] text-slate-500">
          খাতে ট্যাপ করে তার ধরন দেখুন। বাংলা বা English-এ খুঁজুন।
        </p>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="খাত খুঁজুন"
            placeholder="খুঁজুন, যেমন: bazar, uber, ওষুধ"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-9 text-sm transition focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="খোঁজা মুছুন"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {query ? (
          <>
          {hits.length === 0 ? (
            !canMake && (
              <p className="rounded-2xl bg-slate-50 p-6 text-center text-xs font-semibold text-slate-500">
                কিছু পাওয়া যায়নি
              </p>
            )
          ) : (
            <div className="space-y-2">
            {canMake && <p className="text-[11px] font-bold text-slate-500">আগে থেকেই আছে</p>}
            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80">
              {hits.map((h) => {
                const active =
                  cat === h.category.name && type === (h.sub?.id ?? null);
                return (
                  <button
                    key={`${h.category.name}/${h.sub?.id ?? ""}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCat(h.category.name);
                      setType(h.sub?.id ?? null);
                      setOpen(h.category.name);
                      setQuery("");
                    }}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition ${active ? "bg-emerald-50" : "bg-white hover:bg-slate-50"}`}
                  >
                    <CatIcon name={h.category.name} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-slate-800">
                        {h.sub ? h.sub.name : h.category.name}
                      </span>
                      <span className="block truncate text-[10px] text-slate-400">
                        {h.sub ? `${h.category.name} খাতের ধরন` : typesLine(h.category)} ·{" "}
                        {catalog.groupOf(h.category.name)?.name}
                      </span>
                    </span>
                    {active && <Check className="h-4 w-4 text-emerald-600" />}
                  </button>
                );
              })}
            </div>
            </div>
          )}
          {canMake && (
            <section className="space-y-2">
              <p className="text-[11px] font-bold text-slate-500">
                {hits.length ? "অথবা আলাদা খাত বানান" : "এই নামে কোনো খাত নেই, বানিয়ে নিন"}
              </p>
              <div className="space-y-3 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 p-3.5">
                <div className="flex items-center gap-3">
                  <LookIcon
                    icon={look.icon}
                    color={look.color}
                    tint={CUSTOM_COLORS.find((c) => c.color === look.color)?.tint ?? "#f1f5f9"}
                    size="xl"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{wanted}</p>
                    <p className="text-[11px] text-slate-500">
                      নতুন খাত · {catalog.groupsFor(kind).find((g) => g.id === look.group)?.name} গ্রুপে
                    </p>
                  </div>
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  নাম দেখে আইকন, রং আর গ্রুপ বেছে দেওয়া হয়েছে
                </p>
                {error && (
                  <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {error}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ name: wanted, group: look.group })}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:border-emerald-400"
                  >
                    নিজে সাজান
                  </button>
                  <button
                    type="button"
                    onClick={makeNow}
                    disabled={pending}
                    className="flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {pending ? "তৈরি হচ্ছে…" : "খাত বানিয়ে বেছে নিন"}
                  </button>
                </div>
              </div>
            </section>
          )}
          </>
        ) : (
          catalog.groupsFor(kind).map((g) => (
            <section key={g.id}>
              <GroupHeader group={g} />
              <div className="grid grid-cols-4 gap-x-1 gap-y-3">
                {rowsOf(g.categories).map((row, i) => (
                  <Fragment key={i}>
                    {row.map((c) => (
                      <CategoryTile
                        key={c.name}
                        name={c.name}
                        selected={cat === c.name}
                        line={
                          cat === c.name && type
                            ? catalog.subName(c.name, type)
                            : typesLine(c)
                        }
                        onClick={() => tap(c.name)}
                      />
                    ))}
                    {row.some((c) => c.name === open) && (catalog.categoryDef(open!)?.subs.length ?? 0) > 0 && (
                      <TypeChips
                        def={catalog.categoryDef(open!)!}
                        type={cat === open ? type : null}
                        onPick={(id) => {
                          setCat(open!);
                          setType(id);
                        }}
                      />
                    )}
                  </Fragment>
                ))}
                <NewCategoryTile onClick={() => setForm({ name: "", group: g.id })} />
              </div>
            </section>
          ))
        )}
      </div>

      {/* Choice and confirm, pinned to the sheet's bottom */}
      <div className="sticky bottom-0 border-t border-slate-100 bg-white/95 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-2 pl-2.5">
          <CatIcon name={cat} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-900">
              {cat}
              {type && (
                <span className="text-slate-500"> › {catalog.subName(cat, type)}</span>
              )}
            </p>
            <p className="truncate text-[10px] text-slate-400">
              {kind === "expense" ? "ব্যয়" : "আয়"}
              {group ? ` · ${group.name}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDone(cat, type)}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-95"
          >
            ঠিক আছে <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** The open category's types, spanning the grid under its row. */
function TypeChips({
  def,
  type,
  onPick,
}: {
  def: CategoryDef;
  type: string | null;
  onPick: (id: string | null) => void;
}) {
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
      active
        ? "border-emerald-600 bg-emerald-600 text-white"
        : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400"
    }`;
  return (
    <div
      className="col-span-4 animate-fade rounded-2xl bg-slate-50 p-3"
      role="group"
      aria-label={`${def.name}: ধরন`}
    >
      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
        {def.name}: ধরন
      </p>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={type === null}
          onClick={() => onPick(null)}
          className={chip(type === null)}
        >
          সাধারণ
        </button>
        {def.subs.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={type === s.id}
            onClick={() => onPick(s.id)}
            className={chip(type === s.id)}
          >
            {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}
