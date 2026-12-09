"use client";

import { ArrowRight, Check, Pencil, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useState, useTransition, type ReactNode } from "react";
import { addType, createCategory, deleteType, renameType } from "@/app/[lang]/(app)/categories/actions";
import { bn } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import {
  CUSTOM_COLORS,
  nameIn,
  suggestLook,
  type CategoryDef,
  type CategoryGroup,
  type CustomCategory,
  type Kind,
} from "@/lib/categories";
import { useAddToCatalog, useCatalog } from "./CatalogProvider";
import CategoryForm from "./CategoryForm";
import CatIcon, { LookIcon } from "./CatIcon";
import { useLang, useT } from "./LangProvider";
import { Sheet } from "./Sheet";

/* ---------- Pieces shared with the /categories page ---------- */

export function GroupHeader({
  group,
  aside,
}: {
  group: CategoryGroup;
  aside?: ReactNode;
}) {
  const lang = useLang();
  return (
    <div className="mb-2 flex items-center gap-2">
      <span
        className={`h-2.5 w-2.5 shrink-0 rounded-[4px] ${group.dot}`}
        aria-hidden="true"
      />
      <h4 className="shrink-0 text-xs font-bold text-slate-800">
        {nameIn(group.name, lang)}
      </h4>
      <span className="h-px flex-1 bg-slate-200/80" aria-hidden="true" />
      {aside ?? (
        <span className="font-num rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
          {bn(group.categories.length, lang)}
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
  const lang = useLang();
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
        {nameIn(name, lang)}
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
  const t = useT();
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
      <span className="text-[11px] font-semibold leading-tight text-emerald-700">{t("নতুন খাত", "New category")}</span>
      <span className="-mt-1 text-[10px] text-slate-400">{t("নিজে বানান", "Make your own")}</span>
    </button>
  );
}

export const typesLine = (c: CategoryDef, t: T, lang: Lang) =>
  c.subs.length
    ? t(`${bn(c.subs.length)}টি ধরন`, `${bn(c.subs.length, lang)} ${c.subs.length === 1 ? "type" : "types"}`)
    : c.customId
      ? t("নিজের খাত", "Your own")
      : t("ধরন নেই", "No types");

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
  const t = useT();
  const lang = useLang();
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
      title={t("খাত বেছে নিন", "Choose a category")}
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
          {t("খাতে ট্যাপ করে তার ধরন দেখুন। বাংলা বা English-এ খুঁজুন।", "Tap a category to see its types. Search in English or Bangla.")}
        </p>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("খাত খুঁজুন", "Search categories")}
            placeholder={t("খুঁজুন, যেমন: bazar, uber, ওষুধ", "Search, e.g. groceries, uber, medicine")}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-9 text-sm transition focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t("খোঁজা মুছুন", "Clear search")}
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
                {t("কিছু পাওয়া যায়নি", "Nothing found")}
              </p>
            )
          ) : (
            <div className="space-y-2">
            {canMake && <p className="text-[11px] font-bold text-slate-500">{t("আগে থেকেই আছে", "Already there")}</p>}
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
                        {nameIn(h.sub ? h.sub.name : h.category.name, lang)}
                      </span>
                      <span className="block truncate text-[10px] text-slate-400">
                        {h.sub
                          ? t(`${h.category.name} খাতের ধরন`, `Type in ${nameIn(h.category.name, lang)}`)
                          : typesLine(h.category, t, lang)}{" "}
                        · {nameIn(catalog.groupOf(h.category.name)?.name ?? "", lang)}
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
                {hits.length
                  ? t("অথবা আলাদা খাত বানান", "Or make a separate category")
                  : t("এই নামে কোনো খাত নেই, বানিয়ে নিন", "No category by this name. Make one")}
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
                      {(() => {
                        const groupName = nameIn(catalog.groupsFor(kind).find((g) => g.id === look.group)?.name ?? "", lang);
                        return t(`নতুন খাত · ${groupName} গ্রুপে`, `New category · in ${groupName}`);
                      })()}
                    </p>
                  </div>
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  {t("নাম দেখে আইকন, রং আর গ্রুপ বেছে দেওয়া হয়েছে", "Icon, colour and group picked from the name")}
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
                    {t("নিজে সাজান", "Customise")}
                  </button>
                  <button
                    type="button"
                    onClick={makeNow}
                    disabled={pending}
                    className="flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {pending ? t("তৈরি হচ্ছে…", "Creating…") : t("খাত বানিয়ে বেছে নিন", "Create and choose")}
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
                            ? catalog.subName(c.name, type, lang)
                            : typesLine(c, t, lang)
                        }
                        onClick={() => tap(c.name)}
                      />
                    ))}
                    {row.some((c) => c.name === open) && (
                      <TypeChips
                        key={open}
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
              {nameIn(cat, lang)}
              {type && (
                <span className="text-slate-500"> › {catalog.subName(cat, type, lang)}</span>
              )}
            </p>
            <p className="truncate text-[10px] text-slate-400">
              {kind === "expense" ? t("ব্যয়", "Expense") : t("আয়", "Income")}
              {group ? ` · ${nameIn(group.name, lang)}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDone(cat, type)}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-95"
          >
            {t("ঠিক আছে", "Done")} <ArrowRight className="h-4 w-4" />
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
  const t = useT();
  const lang = useLang();
  const addToCatalog = useAddToCatalog();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState(false);
  // The type being renamed, and the one waiting for a second tap to delete.
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const defName = nameIn(def.name, lang);

  function save() {
    if (!newName.trim()) {
      setAdding(false);
      return;
    }
    setError("");
    startSaving(async () => {
      const res = await addType(def.name, newName);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      if (res.category) addToCatalog(res.category);
      onPick(res.sub);
      setNewName("");
      setAdding(false);
    });
  }

  function rename(id: string) {
    const old = def.subs.find((s) => s.id === id);
    if (!renameText.trim() || renameText.trim() === old?.name) {
      setRenaming(null);
      return;
    }
    setError("");
    startSaving(async () => {
      const res = await renameType(def.name, id, renameText);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      addToCatalog(res.category);
      setRenaming(null);
    });
  }

  function remove(id: string) {
    setError("");
    startSaving(async () => {
      const res = await deleteType(def.name, id);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      addToCatalog(res.category);
      if (type === id) onPick(null);
      setDeleting(null);
    });
  }

  function toggleEditing() {
    setEditing((e) => !e);
    setAdding(false);
    setRenaming(null);
    setDeleting(null);
    setError("");
  }

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
      active
        ? "border-emerald-600 bg-emerald-600 text-white"
        : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400"
    }`;
  const nameInput = (value: string, onChange: (v: string) => void, onEnter: () => void, onEscape: () => void, label: string) => (
    <input
      autoFocus
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onEnter();
        } else if (e.key === "Escape") {
          e.stopPropagation();
          onEscape();
        }
      }}
      maxLength={24}
      aria-label={label}
      placeholder={t("নাম লিখুন", "Type a name")}
      className="w-28 bg-transparent text-[11px] font-semibold text-slate-800 placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden"
    />
  );
  const okButton = (onClick: () => void, label: string, danger = false) => (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      aria-label={label}
      className={`rounded-full p-1 text-white disabled:opacity-60 ${danger ? "bg-rose-600" : "bg-emerald-600"}`}
    >
      <Check className="h-3 w-3" strokeWidth={3} />
    </button>
  );

  return (
    <div
      className="col-span-4 animate-fade rounded-2xl bg-slate-50 p-3"
      role="group"
      aria-label={t(`${def.name}: ধরন`, `${defName}: types`)}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{t(`${def.name}: ধরন`, `${defName}: types`)}</p>
        {def.subs.length > 0 && (
          <button
            type="button"
            onClick={toggleEditing}
            aria-pressed={editing}
            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50"
          >
            {editing ? (
              t("হয়ে গেছে", "Done")
            ) : (
              <>
                <Pencil className="h-3 w-3" />
                {t("সম্পাদনা", "Edit")}
              </>
            )}
          </button>
        )}
      </div>

      {editing ? (
        <div className="flex flex-wrap gap-1.5">
          {def.subs.map((s) =>
            renaming === s.id ? (
              <span key={s.id} className="flex items-center gap-1 rounded-full border border-emerald-400 bg-white py-0.5 pl-3 pr-0.5">
                {nameInput(renameText, setRenameText, () => rename(s.id), () => setRenaming(null), t("ধরনের নতুন নাম", "New name for the type"))}
                {okButton(() => rename(s.id), t("নাম রাখুন", "Save name"))}
              </span>
            ) : deleting === s.id ? (
              <span key={s.id} className="flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 py-0.5 pl-3 pr-0.5">
                <span className="text-[11px] font-semibold text-rose-700">{t(`"${s.name}" মুছবেন?`, `Delete "${nameIn(s.name, lang)}"?`)}</span>
                <button
                  type="button"
                  onClick={() => setDeleting(null)}
                  aria-label={t("না", "No")}
                  className="rounded-full p-1 text-rose-400 hover:text-rose-700"
                >
                  <X className="h-3 w-3" strokeWidth={3} />
                </button>
                {okButton(() => remove(s.id), t("হ্যাঁ, মুছুন", "Yes, delete"), true)}
              </span>
            ) : (
              <span key={s.id} className="flex items-center rounded-full border border-slate-200 bg-white text-[11px] font-semibold text-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setDeleting(null);
                    setRenaming(s.id);
                    setRenameText(nameIn(s.name, lang));
                  }}
                  aria-label={t(`"${s.name}" এর নাম বদলান`, `Rename "${nameIn(s.name, lang)}"`)}
                  className="flex items-center gap-1 py-1.5 pl-3 pr-1.5 hover:text-emerald-700"
                >
                  {nameIn(s.name, lang)}
                  <Pencil className="h-3 w-3 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenaming(null);
                    setDeleting(s.id);
                  }}
                  aria-label={t(`"${s.name}" মুছুন`, `Delete "${nameIn(s.name, lang)}"`)}
                  className="border-l border-slate-200 py-1.5 pl-1.5 pr-2.5 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </span>
            ),
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={type === null} onClick={() => onPick(null)} className={chip(type === null)}>
            {t("সাধারণ", "General")}
          </button>
          {def.subs.map((s) => (
            <button key={s.id} type="button" aria-pressed={type === s.id} onClick={() => onPick(s.id)} className={chip(type === s.id)}>
              {nameIn(s.name, lang)}
            </button>
          ))}
          {adding ? (
            <span className="flex items-center gap-1 rounded-full border border-emerald-400 bg-white py-0.5 pl-3 pr-0.5">
              {nameInput(newName, setNewName, save, () => {
                setAdding(false);
                setNewName("");
              }, t("নতুন ধরনের নাম", "New type name"))}
              {okButton(save, t("যোগ করুন", "Add"))}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex items-center gap-1 rounded-full border border-dashed border-emerald-300 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 transition hover:border-emerald-500 hover:bg-emerald-50"
            >
              <Plus className="h-3 w-3" strokeWidth={2.5} />
              {t("নতুন ধরন", "New type")}
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-[11px] font-semibold text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
