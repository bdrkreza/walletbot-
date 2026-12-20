"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { onlineOnly } from "@/lib/offline-run";
import { Eye, Plus, Search, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useAddToCatalog, useCatalog } from "@/components/CatalogProvider";
import CategoryForm from "@/components/CategoryForm";
import CatIcon from "@/components/CatIcon";
import { CategoryTile, GroupHeader, rowsOf, typesLine } from "@/components/CategoryPicker";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn, type Kind } from "@/lib/categories";
import { bn } from "@/lib/format";
import { setCategoryHidden } from "./actions";
import CategorySheet from "./CategorySheet";
import type { Usage } from "./DeleteDialog";

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";

/** The categories to manage: make, change, hide or delete them and their types. */
function CategoriesView({
  usage,
  budgets,
}: {
  /** Entries per category of the user's own, by row id. */
  usage: Record<string, Usage>;
  /** Monthly limit per category name. */
  budgets: Record<string, number | null>;
}) {
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const addToCatalog = useAddToCatalog();
  const [kind, setKind] = useState<Kind>("expense");
  const [query, setQuery] = useState("");
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [restoring, startRestore] = useTransition();

  const groups = catalog.groupsFor(kind);
  const count = groups.reduce((n, g) => n + g.categories.length, 0);
  const hidden = catalog.hiddenOf(kind);
  // While searching, only categories that match by name or by one of their types.
  const matches = query ? new Set(catalog.searchCategories(query, kind).map((h) => h.category.name)) : null;
  const shown = groups
    .map((g) => ({ ...g, categories: matches ? g.categories.filter((c) => matches.has(c.name)) : g.categories }))
    .filter((g) => !matches || g.categories.length > 0);

  function restore(name: string) {
    startRestore(async () => {
      const res = await onlineOnly(t, () => setCategoryHidden(name, false));
      if (res.ok) addToCatalog(res.category);
      toast(res.message);
    });
  }

  const openDef = open ? catalog.categoryDef(open) : null;
  const openId = openDef?.customId;

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-slate-900">{t("খাতসমূহ", "Categories")}</h2>
          <p className="text-[11px] text-slate-500">
            {lang === "en" ? (
              <>
                <span className="font-num">{bn(count, lang)}</span> categories · tap one to change it
              </>
            ) : (
              <>
                <span className="font-num">{bn(count)}</span>টি খাত · বদলাতে খাতে ট্যাপ করুন
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 rounded-xl bg-slate-200/60 p-0.75" role="group" aria-label={t("ধরন", "Type")}>
          {(
            [
              ["expense", t("ব্যয়", "Expense")],
              ["income", t("আয়", "Income")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={kind === key}
              onClick={() => {
                setKind(key);
                setShowHidden(false);
              }}
              className={`rounded-[10px] px-3.5 py-1.5 text-xs transition ${
                kind === key ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("খাত খুঁজুন", "Search categories")}
          placeholder={t("খুঁজুন, যেমন: bazar, uber, ওষুধ", "Search, e.g. groceries, uber, medicine")}
          className="w-full rounded-2xl border border-slate-200/90 bg-white py-3 pl-10 pr-9 text-sm transition focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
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

      <section className={`${CARD} space-y-5 px-3 pb-4 pt-4`}>
        {shown.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs font-semibold text-slate-500">{t("কিছু পাওয়া যায়নি", "Nothing found")}</p>
        ) : (
          shown.map((g) => (
            <div key={g.id}>
              <GroupHeader group={g} />
              <div className="grid grid-cols-4 gap-x-1 gap-y-3">
                {rowsOf(g.categories).map((row, i) => (
                  <Fragment key={i}>
                    {row.map((c) => (
                      <CategoryTile key={c.name} name={c.name} line={typesLine(c, t, lang)} onClick={() => setOpen(c.name)} />
                    ))}
                  </Fragment>
                ))}
              </div>
            </div>
          ))
        )}
      </section>

      {hidden.length > 0 && (
        <section className={`${CARD} px-4 py-3`}>
          <button
            type="button"
            aria-expanded={showHidden}
            onClick={() => setShowHidden((s) => !s)}
            className="flex w-full items-center justify-between text-left text-[13px] font-bold text-slate-700"
          >
            <span>
              {t("লুকানো খাত", "Hidden categories")} <span className="font-num font-semibold text-slate-400">· {bn(hidden.length, lang)}</span>
            </span>
            <span className="text-xs font-semibold text-emerald-700">{showHidden ? t("বন্ধ করুন", "Close") : t("দেখুন", "Show")}</span>
          </button>
          {showHidden && (
            <div className="mt-2 divide-y divide-slate-100">
              {hidden.map((c) => (
                <div key={c.name} className="flex items-center gap-3 py-2.5">
                  <span className="opacity-60">
                    <CatIcon name={c.name} size="md" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-500">{nameIn(c.name, lang)}</span>
                  <button
                    type="button"
                    onClick={() => restore(c.name)}
                    disabled={restoring}
                    className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {t("ফিরিয়ে আনুন", "Bring back")}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <NewCategoryFab onClick={() => setMaking(true)} />

      {open && (
        <CategorySheet
          key={open}
          name={open}
          usage={openId ? usage[openId] : undefined}
          budget={budgets[open] ?? null}
          onClose={() => setOpen(null)}
          toast={toast}
        />
      )}

      {making && (
        <CategoryForm
          kind={kind}
          onClose={() => setMaking(false)}
          onSaved={(_, message) => {
            setMaking(false);
            toast(message);
          }}
        />
      )}
    </div>
  );
}

/**
 * "+ নতুন খাত", floating at the bottom right of the page while it scrolls. It sits at the
 * end of the page and sticks to the bottom, so it also keeps the last row from being covered.
 * While the page scrolls it shrinks to a plain +.
 */
function NewCategoryFab({ onClick }: { onClick: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const scroller = ref.current?.closest("main");
    if (!scroller) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      setCompact(true);
      clearTimeout(timer);
      timer = setTimeout(() => setCompact(false), 700);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={ref} className="pointer-events-none sticky bottom-4 z-20 flex justify-end pt-2">
      <button
        type="button"
        onClick={onClick}
        aria-label={t("নতুন খাত", "New category")}
        className={`pointer-events-auto flex h-13 items-center justify-center gap-1.5 rounded-full bg-emerald-600 text-sm font-bold text-white shadow-lg shadow-emerald-700/30 transition-all duration-200 hover:bg-emerald-700 active:scale-95 ${
          compact ? "w-13" : "px-5"
        }`}
      >
        <Plus className="h-5 w-5 shrink-0" strokeWidth={2.6} />
        {!compact && <span className="whitespace-nowrap">{t("নতুন খাত", "New category")}</span>}
      </button>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function CategoriesClient(props: import("react").ComponentProps<typeof CategoriesView>) {
  useRememberScreen("categories", props);
  return <CategoriesView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function CategoriesRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen={"categories"} fallback={children} view={(props: import("react").ComponentProps<typeof CategoriesView>) => <CategoriesView {...props} />} />;
}
