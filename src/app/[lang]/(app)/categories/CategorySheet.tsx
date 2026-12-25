"use client";

import LineInput from "@/components/LineInput";
import { onlineOnly } from "@/lib/offline-run";
import { ArrowRight, Check, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAddToCatalog, useCatalog } from "@/components/CatalogProvider";
import CategoryForm from "@/components/CategoryForm";
import CatIcon from "@/components/CatIcon";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { FALLBACK_CATEGORIES, nameIn } from "@/lib/categories";
import { bn } from "@/lib/format";
import { addType, deleteType, renameType, setCategoryHidden } from "./actions";
import DeleteDialog, { type Usage } from "./DeleteDialog";
import { focusOnOpen } from "@/lib/focus";

/** One category: its look, its types, and hiding or deleting it. */
export default function CategorySheet({
  name,
  usage,
  budget,
  onClose,
  toast,
}: {
  name: string;
  usage?: Usage;
  budget: number | null;
  onClose: () => void;
  toast: (message: string) => void;
}) {
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const addToCatalog = useAddToCatalog();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const def = catalog.categoryDef(name);
  if (!def) return null;
  const own = def.customId ? catalog.custom.find((c) => c.id === def.customId) : undefined;
  const group = catalog.groupOf(name);
  const canHide = !own && !FALLBACK_CATEGORIES.includes(name);

  function hide() {
    setError("");
    startTransition(async () => {
      const res = await onlineOnly(t, () => setCategoryHidden(name, true));
      if (!res.ok) {
        setError(res.message);
        return;
      }
      addToCatalog(res.category);
      onClose();
      toast(res.message);
    });
  }

  return (
    <Sheet
      title={nameIn(name, lang)}
      onClose={onClose}
      overlay={
        (editing && own && (
          <CategoryForm
            kind={own.kind}
            initial={own}
            onClose={() => setEditing(false)}
            onSaved={(_, message) => {
              // A rename changes the name this sheet follows, so close it.
              onClose();
              toast(message);
            }}
          />
        )) ||
        (deleting && own && (
          <DeleteDialog
            category={own}
            usage={usage}
            budget={budget}
            onClose={() => setDeleting(false)}
            onDone={(message) => {
              onClose();
              toast(message);
            }}
          />
        ))
      }
    >
      <div className="space-y-4 px-5 pb-6 pt-4">
        <div className="flex items-center gap-3.5">
          <CatIcon name={name} size="xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold text-slate-900">{nameIn(name, lang)}</p>
            <p className="text-xs text-slate-500">
              {def.kind === "expense" ? t("ব্যয়", "Expense") : t("আয়", "Income")}
              {group ? ` · ${nameIn(group.name, lang)}` : ""}
            </p>
          </div>
          {own && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
            >
              <Pencil className="h-3.5 w-3.5" />
              {t("সাজান", "Edit")}
            </button>
          )}
        </div>

        <TypeList key={name} name={name} />

        <Link
          href={`/categories/${def.slug}`}
          className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          {t("এই খাতের হিসাব দেখুন", "See this category's entries")}
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>

        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}

        {own && (
          <button
            type="button"
            onClick={() => setDeleting(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-200 py-3 text-sm font-bold text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" />
            {t("খাত মুছুন", "Delete category")}
          </button>
        )}

        {canHide &&
          (hiding ? (
            <div className="space-y-2.5 rounded-2xl bg-amber-50 p-3.5">
              <p className="text-xs leading-relaxed text-amber-900">
                {t(
                  "লুকালে খাতটি আর কোথাও বাছাই করা যাবে না। পুরোনো হিসাবগুলো যেমন আছে তেমনই থাকবে, পরে চাইলে ফিরিয়েও আনা যাবে।",
                  "Once hidden, it can't be picked anywhere. Its entries stay as they are, and you can bring it back later.",
                )}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setHiding(false)}
                  disabled={pending}
                  className="flex-1 rounded-xl bg-white py-2.5 text-xs font-bold text-slate-700 disabled:opacity-60"
                >
                  {t("বাতিল", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={hide}
                  disabled={pending}
                  className="flex-[1.4] rounded-xl bg-amber-600 py-2.5 text-xs font-bold text-white disabled:opacity-60"
                >
                  {pending ? t("লুকাচ্ছি…", "Hiding…") : t("হ্যাঁ, লুকান", "Yes, hide it")}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setHiding(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
            >
              <EyeOff className="h-4 w-4" />
              {t("খাত লুকান", "Hide category")}
            </button>
          ))}
      </div>
    </Sheet>
  );
}

/** A category's types as rows: add one, rename one, or delete one. */
function TypeList({ name }: { name: string }) {
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const addToCatalog = useAddToCatalog();
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const subs = catalog.subsOf(name);

  function run(work: () => Promise<{ ok: true; message: string; category?: Parameters<typeof addToCatalog>[0] } | { ok: false; message: string }>, done: () => void) {
    setError("");
    startSaving(async () => {
      const res = await onlineOnly(t, work);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      if (res.category) addToCatalog(res.category);
      done();
    });
  }

  function add() {
    if (!newName.trim()) return;
    run(() => addType(name, newName), () => setNewName(""));
  }

  function rename(id: string) {
    const old = subs.find((s) => s.id === id);
    if (!renameText.trim() || renameText.trim() === old?.name) {
      setRenaming(null);
      return;
    }
    run(() => renameType(name, id, renameText), () => setRenaming(null));
  }

  const iconButton = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition disabled:opacity-60";

  return (
    <section>
      <h4 className="mb-2 text-xs font-bold text-slate-700">
        {t("ধরন", "Types")} <span className="font-num font-semibold text-slate-400">· {bn(subs.length, lang)}</span>
      </h4>
      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80">
        {subs.map((s) =>
          renaming === s.id ? (
            <div key={s.id} className="flex items-center gap-2 bg-emerald-50/50 py-1.5 pl-3.5 pr-1.5">
              <LineInput
                {...focusOnOpen()}
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") rename(s.id);
                  else if (e.key === "Escape") {
                    e.stopPropagation();
                    setRenaming(null);
                  }
                }}
                maxLength={24}
                aria-label={t("ধরনের নতুন নাম", "New name for the type")}
                className="min-w-0 flex-1 bg-transparent py-1.5 text-sm font-semibold text-slate-900 focus:outline-hidden"
              />
              <button type="button" onClick={() => setRenaming(null)} aria-label={t("বাতিল", "Cancel")} className={`${iconButton} text-slate-400 hover:bg-slate-100`}>
                <X className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => rename(s.id)} disabled={saving} aria-label={t("নাম রাখুন", "Save name")} className={`${iconButton} bg-emerald-600 text-white`}>
                <Check className="h-4 w-4" strokeWidth={2.6} />
              </button>
            </div>
          ) : deleting === s.id ? (
            <div key={s.id} className="flex items-center gap-2 bg-rose-50 py-1.5 pl-3.5 pr-1.5">
              <span className="min-w-0 flex-1 truncate py-1.5 text-sm font-semibold text-rose-800">
                {t(`"${s.name}" মুছবেন?`, `Delete "${nameIn(s.name, lang)}"?`)}
              </span>
              <button type="button" onClick={() => setDeleting(null)} aria-label={t("না", "No")} className={`${iconButton} text-rose-400 hover:bg-rose-100`}>
                <X className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => run(() => deleteType(name, s.id), () => setDeleting(null))}
                disabled={saving}
                aria-label={t("হ্যাঁ, মুছুন", "Yes, delete")}
                className={`${iconButton} bg-rose-600 text-white`}
              >
                <Check className="h-4 w-4" strokeWidth={2.6} />
              </button>
            </div>
          ) : (
            <div key={s.id} className="flex items-center gap-1 py-1.5 pl-3.5 pr-1.5">
              <span className="min-w-0 flex-1 truncate py-1.5 text-sm font-semibold text-slate-800">{nameIn(s.name, lang)}</span>
              <button
                type="button"
                onClick={() => {
                  setDeleting(null);
                  setRenaming(s.id);
                  setRenameText(nameIn(s.name, lang));
                }}
                aria-label={t(`"${s.name}" এর নাম বদলান`, `Rename "${nameIn(s.name, lang)}"`)}
                className={`${iconButton} text-slate-400 hover:bg-slate-100 hover:text-slate-700`}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setRenaming(null);
                  setDeleting(s.id);
                }}
                aria-label={t(`"${s.name}" মুছুন`, `Delete "${nameIn(s.name, lang)}"`)}
                className={`${iconButton} text-slate-400 hover:bg-rose-50 hover:text-rose-600`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ),
        )}
        {(
          <div className="flex items-center gap-2 py-1.5 pl-3.5 pr-1.5">
            <Plus className="h-4 w-4 shrink-0 text-emerald-600" />
            <LineInput
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              enterKeyHint="done"
              maxLength={24}
              aria-label={t("নতুন ধরনের নাম", "New type name")}
              placeholder={t("নতুন ধরন যোগ করুন", "Add a new type")}
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
            />
            {newName.trim() && (
              <button type="button" onClick={add} disabled={saving} aria-label={t("যোগ করুন", "Add")} className={`${iconButton} bg-emerald-600 text-white`}>
                <Check className="h-4 w-4" strokeWidth={2.6} />
              </button>
            )}
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}
    </section>
  );
}
