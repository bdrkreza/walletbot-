"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { CalendarHeart, ChevronRight, LayoutGrid, Plus, SlidersHorizontal, Target, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { CatGlyph } from "@/components/CatIcon";
import { CategoryTile, GroupHeader } from "@/components/CategoryPicker";
import { Modal, Sheet } from "@/components/Sheet";
import { parseAmountInput } from "@/lib/budget";
import { nameIn } from "@/lib/categories";
import { bn, money, taka } from "@/lib/format";
import type { T } from "@/lib/i18n";
import type { SaveBudgetResult } from "./actions";
import { runOrKeep } from "@/lib/offline-run";
import { focusOnOpen } from "@/lib/focus";
import { useWaitingItems } from "@/components/use-waiting-items";
import { applyBudget } from "@/lib/waiting-apply";

export interface BudgetRow {
  name: string;
  color: string;
  budget: number | null;
  spent: number;
  lastMonth: number;
}

const STEP = 500;
const PRESETS = [2000, 5000, 10000];

export interface SalarySetting {
  amount: number | null;
  day: number | null;
}

const BRAND = "#12805a";
const CARD = "card-shadow rounded-2xl border border-slate-900/6 bg-white";

/** Latin digits with Indian grouping, no taka sign: "12,000". */
const num = (n: number) => Math.round(n).toLocaleString("en-IN");

/** Colours per level: CSS variables (globals.css), so dark mode gets its own. */
const LEVEL = {
  ok: { line: "var(--lvl-ok-line)", fill: "var(--lvl-ok-fill)", deep: "var(--lvl-ok-deep)" },
  warn: { line: "var(--lvl-warn-line)", fill: "var(--lvl-warn-fill)", deep: "var(--lvl-warn-deep)" },
  over: { line: "var(--lvl-over-line)", fill: "var(--lvl-over-fill)", deep: "var(--lvl-over-deep)" },
} as const;

const levelLabel = (t: T) => ({
  ok: t("ঠিক আছে", "On track"),
  warn: t("প্রায় শেষ", "Almost used up"),
  over: t("বাজেটের বেশি", "Over budget"),
});

const levelOf = (pct: number) => (pct >= 100 ? "over" : pct >= 80 ? "warn" : "ok");

/** The month's share of the limit used, as a ring. */
function Ring({ pct }: { pct: number }) {
  const t = useT();
  const c = 2 * Math.PI * 60;
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="70" cy="70" r="60" fill="none" className="stroke-slate-100" strokeWidth="14" />
        {pct > 0 && (
          <circle
            cx="70"
            cy="70"
            r="60"
            fill="none"
            style={{ stroke: LEVEL[levelOf(pct)].line }}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${(c * Math.min(pct, 100)) / 100} ${c}`}
            className="transition-[stroke-dasharray] duration-700 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-num text-2xl font-extrabold text-slate-900">{pct}%</span>
        <span className="text-[11px] text-slate-500">{t("খরচ হয়েছে", "spent")}</span>
      </div>
    </div>
  );
}

/**
 * A category's round icon as a jar: it fills from the bottom with the share of
 * the limit spent, with a wave on top. `mark` draws a dashed line at another share.
 */
function Jar({
  name,
  pct,
  big = false,
  mark = null,
  icon,
}: {
  name: string;
  pct: number;
  big?: boolean;
  mark?: number | null;
  icon?: ReactNode;
}) {
  const l = LEVEL[levelOf(pct)];
  const h = Math.min(Math.max(pct, 0), 100);
  const wave = "M0 6 Q15 0 30 6 T60 6 T90 6 T120 6";
  return (
    <span
      className={`relative block shrink-0 overflow-hidden rounded-full border-[2.5px] bg-white transition-colors ${big ? "h-28 w-28" : "h-20 w-20"}`}
      style={{ borderColor: l.line }}
      aria-hidden="true"
    >
      <span
        className="absolute inset-x-0 bottom-0 transition-[height,background-color] duration-700 ease-out"
        style={{ height: `${h}%`, background: l.fill }}
      >
        {h > 0 && h < 100 && (
          <svg viewBox="0 0 120 10" preserveAspectRatio="none" className="absolute inset-x-0 -top-1.75 h-2 w-full">
            <path d={`${wave} V10 H0Z`} style={{ fill: l.fill }} className="transition-[fill] duration-700" />
            <path d={wave} fill="none" style={{ stroke: l.line }} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
      </span>
      {mark !== null && mark > 0 && (
        <span
          className="absolute inset-x-0 border-t-2 border-dashed border-slate-400/70"
          style={{ bottom: `${Math.min(mark, 100)}%` }}
        />
      )}
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-px">
        {icon ?? <CatGlyph name={name} className={big ? "h-7 w-7" : "h-5 w-5"} />}
        <span className={`font-num font-extrabold ${big ? "text-[15px]" : "text-[11px]"}`} style={{ color: l.deep }}>
          {pct}%
        </span>
      </span>
    </span>
  );
}

function BudgetView({
  rows,
  monthLabel,
  daysLeft,
  monthlyBudget,
  totalSpent,
  lastTotalSpent,
  salary,
  settingsMissing,
}: {
  rows: BudgetRow[];
  monthLabel: string;
  daysLeft: number;
  monthlyBudget: number | null;
  totalSpent: number;
  lastTotalSpent: number;
  salary: SalarySetting;
  settingsMissing: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const [editing, setEditing] = useState<BudgetRow | null>(null);
  const [editingTotal, setEditingTotal] = useState(false);
  const [editingSalary, setEditingSalary] = useState(false);
  const [editingAll, setEditingAll] = useState(false);

  const budgeted = rows
    .filter((r) => r.budget)
    .sort((a, b) => b.spent / b.budget! - a.spent / a.budget!);

  const catTotal = budgeted.reduce((s, r) => s + r.budget!, 0);
  const catUsed = budgeted.reduce((s, r) => s + r.spent, 0);
  const unset = rows.length - budgeted.length;

  // With a total budget, the summary covers every expense; otherwise the budgeted categories.
  const totalMode = monthlyBudget !== null;
  const total = totalMode ? monthlyBudget : catTotal;
  const used = totalMode ? totalSpent : catUsed;
  const left = total - used;
  const pct = total > 0 ? Math.round((used / total) * 100) : 0;

  const totalRow: BudgetRow = {
    name: t("মাসের মোট বাজেট", "Monthly total budget"),
    color: BRAND,
    budget: monthlyBudget,
    spent: totalSpent,
    lastMonth: lastTotalSpent,
  };

  // Saved from a popup over the budgets grid: the grid stays open and shows the new value.
  function savedInGrid(message: string) {
    setEditing(null);
    setEditingTotal(false);
    toast(message);
  }

  function saved(message: string) {
    setEditing(null);
    setEditingTotal(false);
    setEditingSalary(false);
    setEditingAll(false);
    toast(message);
  }

  return (
    <div className="space-y-4 px-4 pb-6 pt-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{t("মাসের বাজেট", "Monthly budget")}</h2>
          <p className="text-xs text-slate-500">
            {monthLabel} · {t("কোন খাতে মাসে কত খরচ করবেন, ঠিক করে রাখুন", "Decide how much to spend on each category")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditingAll(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {t("বাজেট ঠিক করুন", "Set budgets")}
        </button>
      </div>

      <Link
        href="/events"
        className="card-shadow flex items-center gap-3 rounded-2xl border border-slate-900/6 bg-white px-4 py-3 transition hover:border-emerald-300"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
          <CalendarHeart className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900">{t("উৎসব ও ইভেন্ট বাজেট", "Event budgets")}</span>
          <span className="block text-[11px] text-slate-500">{t("ঈদ, বিয়ে, ভ্রমণের জন্য আলাদা বাজেট", "A separate budget for Eid, a wedding or a trip")}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
      </Link>

      {settingsMissing && (
        <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {lang === "en" ? (
            <>
              The total budget and salary need a database update: run <b>npm run db:migrate</b>.
            </>
          ) : (
            <>
              মোট বাজেট আর বেতনের জন্য ডাটাবেস আপডেট বাকি: <b>npm run db:migrate</b> চালান।
            </>
          )}
        </p>
      )}

      <section className={`${CARD} p-4`}>
        <div className="flex items-center gap-4">
          <Ring pct={pct} />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <p className="text-[11px] text-slate-500">{t("খরচ হয়েছে / মোট বাজেট", "Spent / total budget")}</p>
              <p className="font-num text-[15px] font-extrabold text-slate-900">
                {money(used)} <span className="font-semibold text-slate-500">/ {num(total)}</span>
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">{total === 0 ? t("বাজেট", "Budget") : left >= 0 ? t("এখনো খরচ করা যাবে", "Still left to spend") : t("বাজেটের বেশি খরচ", "Spent over budget")}</p>
              <p className={`font-num text-lg font-extrabold ${total === 0 ? "text-slate-400" : left >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                {total === 0 ? t("দেওয়া নেই", "Not set") : money(Math.abs(left))}
              </p>
            </div>
            {total > 0 && daysLeft > 0 && left > 0 && (
              <p className="rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800">
                {lang === "en" ? (
                  <>
                    For the rest of the month you can spend <b className="font-num">{money(Math.floor(left / daysLeft))}</b> a day
                  </>
                ) : (
                  <>
                    মাস শেষ পর্যন্ত দিনে <b className="font-num">{money(Math.floor(left / daysLeft))}</b> করে খরচ করতে পারবেন
                  </>
                )}
              </p>
            )}
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <span className="text-[11px] text-slate-500">{totalMode ? t("এ মাসের সব খরচ মিলিয়ে হিসাব", "Counts all of this month's spending") : t("শুধু যেসব খাতে বাজেট দেওয়া আছে", "Counts only categories with a budget")}</span>
          <button
            type="button"
            onClick={() => setEditingTotal(true)}
            disabled={settingsMissing}
            className="text-[11px] font-semibold text-emerald-700 hover:underline disabled:opacity-50"
          >
            {totalMode ? t("মোট বাজেট বদলান", "Change total budget") : t("পুরো মাসের বাজেট দিন", "Set a budget for the whole month")}
          </button>
        </div>
      </section>

      {budgeted.length === 0 ? (
        <button
          type="button"
          onClick={() => setEditingAll(true)}
          className="w-full rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500"
        >
          {lang === "en" ? (
            <>
              You haven&rsquo;t set any budgets yet. Tap <b className="text-emerald-700">Set budgets</b> and choose how much to spend on each category, e.g. 5000 on food a month.
            </>
          ) : (
            <>
              এখনো কোনো বাজেট দেওয়া হয়নি। উপরের <b className="text-emerald-700">বাজেট ঠিক করুন</b> চেপে কোন খাতে মাসে কত খরচ করবেন ঠিক করুন, যেমন খাবারে মাসে ৫০০০ টাকা।
            </>
          )}
        </button>
      ) : (
        <section className={`${CARD} px-2 pb-4 pt-3.5`}>
          <div className="flex items-center justify-between gap-2 px-2 pb-3">
            <h3 className="text-[13px] font-bold text-slate-700">{t("খাত অনুযায়ী বাজেট", "Budget by category")}</h3>
            <span className="text-[11px] text-slate-500">{t("বোতল যত ভরা, বাজেটের তত বেশি খরচ", "The fuller the jar, the more you've spent")}</span>
          </div>
          <div className="grid grid-cols-3 gap-y-4">
            {budgeted.map((r) => {
              const p = Math.round((r.spent / r.budget!) * 100);
              return (
                <button
                  key={r.name}
                  type="button"
                  onClick={() => setEditing(r)}
                  aria-label={t(
                    `${r.name}: ${money(r.spent)} খরচ, বাজেট ${money(r.budget!)}। বাজেট বদলান`,
                    `${nameIn(r.name, lang)}: ${money(r.spent)} spent of ${money(r.budget!)}. Change budget`,
                  )}
                  className="flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-1.5 text-center transition hover:bg-slate-50 active:scale-95"
                >
                  <Jar name={r.name} pct={p} />
                  <span className="mt-0.5 w-full truncate text-xs font-bold text-slate-900">{nameIn(r.name, lang)}</span>
                  <span className="font-num -mt-0.5 text-[10px] text-slate-500">
                    {num(r.spent)} / {num(r.budget!)}
                  </span>
                </button>
              );
            })}
            {unset > 0 && (
              <button
                type="button"
                onClick={() => setEditingAll(true)}
                aria-label={t(`বাজেট দিন: ${bn(unset)}টি খাতে বাজেট নেই`, `Add budgets: ${unset} ${unset === 1 ? "category has" : "categories have"} no budget`)}
                className="flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-1.5 text-center transition hover:bg-slate-50 active:scale-95"
              >
                <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-dashed border-slate-300 bg-slate-50 text-emerald-600">
                  <Plus className="h-7 w-7" strokeWidth={2.2} />
                </span>
                <span className="mt-0.5 text-xs font-bold text-emerald-700">{t("বাজেট দিন", "Add budget")}</span>
                <span className="-mt-0.5 text-[10px] text-slate-500">{t(`${bn(unset)}টি খাত বাকি`, `${unset} more`)}</span>
              </button>
            )}
            <Link
              href="/categories"
              className="flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-1.5 text-center transition hover:bg-slate-50 active:scale-95"
            >
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <LayoutGrid className="h-7 w-7" strokeWidth={2} />
              </span>
              <span className="mt-0.5 text-xs font-bold text-slate-900">{t("সব খাত", "All categories")}</span>
              <span className="-mt-0.5 text-[10px] text-slate-500">{t("দেখুন", "View")}</span>
            </Link>
          </div>
          <div className="mt-4 flex justify-center gap-3.5 text-[11px] text-slate-600">
            {(["ok", "warn", "over"] as const).map((l) => (
              <span key={l} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: LEVEL[l].line }} />
                {levelLabel(t)[l]}
              </span>
            ))}
          </div>
        </section>
      )}

      <SalaryCard salary={salary} disabled={settingsMissing} onEdit={() => setEditingSalary(true)} />
      {editingAll && (
        <AllBudgetsSheet
          rows={rows}
          monthlyBudget={monthlyBudget}
          settingsMissing={settingsMissing}
          onClose={() => setEditingAll(false)}
          onEdit={setEditing}
          onEditTotal={() => setEditingTotal(true)}
        />
      )}

      {editing && (
        <EditSheet
          key={editing.name}
          row={editing}
          daysLeft={daysLeft}
          onClose={() => setEditing(null)}
          onSaved={editingAll ? savedInGrid : saved}
        />
      )}

      {editingTotal && (
        <EditSheet
          row={totalRow}
          daysLeft={daysLeft}
          step={1000}
          presets={[20000, 30000, 50000]}
          onSave={(amount) => runOrKeep("saveMonthlyBudget", [amount], t, { label: t("মাসের মোট বাজেট", "Monthly budget"), amount: amount ?? undefined })}
          jarIcon={<Target className="h-7 w-7 text-emerald-600" />}
          onClose={() => setEditingTotal(false)}
          onSaved={editingAll ? savedInGrid : saved}
        />
      )}

      {editingSalary && (
        <SalarySheet salary={salary} onClose={() => setEditingSalary(false)} onSaved={saved} />
      )}
    </div>
  );
}

/** "মাসিক বাজেট নির্ধারণ": every category's limit in a service grid; a tap edits one in a popup. */
function AllBudgetsSheet({
  rows,
  monthlyBudget,
  settingsMissing,
  onClose,
  onEdit,
  onEditTotal,
}: {
  rows: BudgetRow[];
  monthlyBudget: number | null;
  settingsMissing: boolean;
  onClose: () => void;
  onEdit: (row: BudgetRow) => void;
  onEditTotal: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const byName = new Map(rows.map((r) => [r.name, r]));
  const set = rows.filter((r) => r.budget).length;

  return (
    <Sheet title={t("কোন খাতে কত বাজেট", "Budget for each category")} onClose={onClose}>
      <div className="space-y-4 p-5">
        <p className="-mt-1 text-[11px] text-slate-500">
          {lang === "en" ? (
            <>
              Tap a category to set how much you want to spend on it each month · <span className="font-num">{set}</span>{" "}
              {set === 1 ? "category has" : "categories have"} a budget
            </>
          ) : (
            <>
              যে খাতে মাসে কত খরচ করবেন ঠিক করতে চান, সেটায় ট্যাপ করুন · <span className="font-num">{bn(set)}</span>টি খাতে বাজেট দেওয়া আছে
            </>
          )}
        </p>

        {!settingsMissing && (
          <button
            type="button"
            onClick={onEditTotal}
            className="flex w-full items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-left transition hover:border-emerald-400"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Target className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-slate-800">{t("মাসের মোট বাজেট", "Monthly total budget")}</span>
              <span className="font-num block text-sm font-extrabold text-emerald-800">{monthlyBudget ? money(monthlyBudget) : t("নেই", "None")}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-emerald-700" />
          </button>
        )}

        {catalog.groupsFor("expense").map((g) => (
          <section key={g.id}>
            <GroupHeader group={g} />
            <div className="grid grid-cols-4 gap-x-1 gap-y-3">
              {g.categories.map((c) => {
                const r = byName.get(c.name);
                if (!r) return null;
                return (
                  <CategoryTile
                    key={c.name}
                    name={c.name}
                    selected={r.budget !== null}
                    dim={r.budget === null}
                    label={`${nameIn(c.name, lang)}: ${r.budget ? `${t("বাজেট", "Budget")} ${money(r.budget)}` : t("বাজেট নেই", "No budget")}`}
                    line={r.budget ? money(r.budget) : t("নেই", "None")}
                    onClick={() => onEdit(r)}
                  />
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Sheet>
  );
}

function SalaryCard({
  salary,
  disabled,
  onEdit,
}: {
  salary: SalarySetting;
  disabled: boolean;
  onEdit: () => void;
}) {
  const t = useT();
  const on = salary.amount !== null && salary.day !== null;
  return (
    <section className={`${CARD} flex items-center gap-3 p-3.5`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
        <Wallet className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-xs font-bold text-slate-900">{t("মাসিক বেতন", "Monthly salary")}</h3>
        <p className="text-[11px] leading-snug text-slate-500">
          {on
            ? t(
                `${money(salary.amount!)} · প্রতি মাসের ${bn(salary.day!)} তারিখে নিজে থেকে যোগ হয়`,
                `${money(salary.amount!)} · added automatically on day ${salary.day} of each month`,
              )
            : t("প্রতি মাসে একই বেতন হলে দিন, নিজে থেকে আয়ে যোগ হবে", "If your salary is the same each month, add it and it will go into income automatically")}
        </p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        disabled={disabled}
        className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
      >
        {on ? t("বদলান", "Change") : t("বেতন দিন", "Add salary")}
      </button>
    </section>
  );
}

function SalarySheet({
  salary,
  onClose,
  onSaved,
}: {
  salary: SalarySetting;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [text, setText] = useState(salary.amount ? String(salary.amount) : "");
  const t = useT();
  const [day, setDay] = useState(salary.day ?? 1);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const value = parseAmountInput(text);
  const amount = value !== null && !Number.isNaN(value) && value > 0 && value < 1e9 ? value : null;

  function save(next: number | null) {
    setError("");
    startTransition(async () => {
      const res = await runOrKeep("saveSalary", [next, day], t, { label: t("মাসিক বেতন", "Monthly salary"), amount: next ?? undefined });
      if (res.ok) onSaved(res.message);
      else setError(res.message);
    });
  }

  return (
    <BudgetSheet
      title={t("মাসিক বেতন", "Monthly salary")}
      subtitle={t("প্রতি মাসে এই দিনে আয় হিসেবে নিজে থেকে যোগ হবে", "Added to income automatically on this day each month")}
      color={BRAND}
      onClose={onClose}
    >
      <form autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (amount === null) {
            setError(text.trim() ? t("শুধু সংখ্যা লিখুন, যেমন ৪২০০০।", "Enter numbers only, e.g. 42000.") : t("বেতনের অঙ্ক দিন।", "Enter your salary amount."));
            return;
          }
          save(amount);
        }}
        className="flex flex-col gap-3.5"
      >
        <label className="flex h-16 items-center justify-center gap-1.5 rounded-2xl border-2 border-brand bg-background px-3">
          <span className="text-2xl text-muted">৳</span>
          <input
            {...focusOnOpen()}
            aria-label={t("মাসিক বেতন", "Monthly salary")}
            inputMode="numeric"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("০", "0")}
            className="w-full min-w-0 bg-transparent text-center text-3xl font-bold outline-none"
          />
        </label>

        <label className="flex items-center justify-between gap-3 text-[15px]">
          <span>{t("প্রতি মাসের কত তারিখে?", "Which day of the month?")}</span>
          <select
            value={day}
            onChange={(e) => setDay(Number(e.target.value))}
            className="h-11 rounded-xl border border-line bg-background px-3 font-semibold outline-none focus:border-brand"
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {t(`${bn(d)} তারিখ`, `Day ${d}`)}
              </option>
            ))}
          </select>
        </label>
        {day > 28 && (
          <p className="-mt-2 text-xs text-muted">{t("ছোট মাসে শেষ দিনে যোগ হবে।", "In shorter months, it is added on the last day.")}</p>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-[#c2432b]">
            {error}
          </p>
        )}

        <div className="flex gap-2.5">
          {salary.amount !== null && (
            <button
              type="button"
              disabled={pending}
              onClick={() => save(null)}
              className="min-h-12 flex-1 rounded-full border border-line font-semibold text-[#a33a20] disabled:opacity-60"
            >
              {t("বন্ধ করুন", "Turn off")}
            </button>
          )}
          <button
            type="submit"
            disabled={pending}
            className="min-h-12 flex-[1.4] rounded-full bg-brand font-bold text-white disabled:opacity-60"
          >
            {pending ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
          </button>
        </div>
      </form>
    </BudgetSheet>
  );
}

/** Edit sheets: the shared bottom sheet with a colour dot and a subtitle. */
function BudgetSheet({
  title,
  subtitle,
  color,
  onClose,
  children,
  jar,
}: {
  title: string;
  subtitle: ReactNode;
  color: string;
  onClose: () => void;
  children: ReactNode;
  /** A centered popup headed by this jar, instead of a bottom sheet. */
  jar?: ReactNode;
}) {
  const t = useT();
  if (jar)
    return (
      <Modal label={title} onClose={onClose}>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("বন্ধ করুন", "Close")}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:text-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col items-center gap-2 text-center">
            {jar}
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          {children}
        </div>
      </Modal>
    );
  return (
    <Sheet
      title={
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} />
          {title}
        </span>
      }
      onClose={onClose}
      tall={false}
    >
      <div className="flex flex-col gap-3.5 p-5">
        <p className="-mt-1 text-xs text-slate-500">{subtitle}</p>
        {children}
      </div>
    </Sheet>
  );
}

function EditSheet({
  row,
  daysLeft,
  step: stepSize = STEP,
  presets = PRESETS,
  onSave,
  jarIcon,
  onClose,
  onSaved,
}: {
  row: BudgetRow;
  daysLeft: number;
  step?: number;
  presets?: number[];
  /** Defaults to saving this category's budget. */
  onSave?: (amount: number | null) => Promise<SaveBudgetResult>;
  /** In place of the category's icon, e.g. for the month's total. */
  jarIcon?: ReactNode;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  const [text, setText] = useState(row.budget ? String(row.budget) : "");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const value = parseAmountInput(text);
  const amount = value !== null && !Number.isNaN(value) && value > 0 && value < 1e9 ? value : null;
  const lastRounded = Math.round(row.lastMonth / 100) * 100;

  function step(delta: number) {
    const base = amount ?? 0;
    const next = Math.max(0, Math.round((base + delta) / stepSize) * stepSize);
    setText(next > 0 ? String(next) : "");
  }

  function save(amount: number | null) {
    setError("");
    startTransition(async () => {
      const res = onSave
        ? await onSave(amount)
        : await runOrKeep("saveBudget", [row.name, amount], t, { label: t(`বাজেট · ${nameIn(row.name, lang)}`, `Budget · ${nameIn(row.name, lang)}`), amount: amount ?? undefined });
      if (res.ok) onSaved(onSave ? res.message : `${nameIn(row.name, lang)}: ${res.message}`);
      else setError(res.message);
    });
  }

  const rest = amount !== null ? amount - row.spent : 0;

  // The jar follows the typed limit; a dashed line keeps the saved one in view.
  const share = (limit: number | null) => (limit ? Math.round((row.spent / limit) * 100) : null);
  const oldPct = share(row.budget);
  const newPct = share(amount) ?? oldPct ?? 0;
  const changed = row.budget !== null && amount !== null && amount !== row.budget;

  return (
    <BudgetSheet
      title={nameIn(row.name, lang)}
      subtitle={
        <>
          {t("এ মাসে খরচ", "Spent this month")} {taka(row.spent, lang)}
          {row.lastMonth > 0 && ` · ${t("গত মাসে", "last month")} ${taka(row.lastMonth, lang)}`}
          {changed && oldPct !== null && (
            <>
              {" "}
              · {t("আগের বাজেটে", "at the old budget")} <b style={{ color: LEVEL[levelOf(oldPct)].deep }}>{bn(oldPct, lang)}%</b>
            </>
          )}
        </>
      }
      color={row.color}
      onClose={onClose}
      jar={<Jar name={row.name} pct={newPct} mark={changed ? oldPct : null} big icon={jarIcon} />}
    >
        <form autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            if (amount === null) {
              setError(text.trim() ? t("শুধু সংখ্যা লিখুন, যেমন ৫০০০।", "Enter numbers only, e.g. 5000.") : t("কত টাকা, সেটা লিখুন।", "Enter an amount."));
              return;
            }
            save(amount);
          }}
          className="flex flex-col gap-3.5"
        >
          <p className="text-center text-sm font-semibold text-slate-700">
            {onSave
              ? t("পুরো মাসে সব মিলিয়ে সর্বোচ্চ কত টাকা খরচ করতে চান?", "How much do you want to spend in total this month, at most?")
              : t("এই খাতে মাসে সর্বোচ্চ কত টাকা খরচ করতে চান?", "How much do you want to spend on this each month, at most?")}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => step(-stepSize)}
              aria-label={t(`${bn(stepSize)} টাকা কমান`, `Decrease by ${stepSize} taka`)}
              className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full border border-line"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M5 12h14" />
              </svg>
            </button>
            <label className="flex h-16 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl border-2 border-brand bg-background px-3">
              <span className="text-2xl text-muted">৳</span>
              <input
                {...focusOnOpen()}
                aria-label={t("মাসের বাজেট", "Monthly budget")}
                inputMode="numeric"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("০", "0")}
                className="w-full min-w-0 bg-transparent text-center text-3xl font-bold outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => step(stepSize)}
              aria-label={t(`${bn(stepSize)} টাকা বাড়ান`, `Increase by ${stepSize} taka`)}
              className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full border border-line"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {lastRounded > 0 && (
              <button
                type="button"
                onClick={() => setText(String(lastRounded))}
                className="min-h-10 rounded-full border border-brand bg-[#e3f1ea] px-3.5 text-sm font-semibold text-[#0d6446]"
              >
                {t("গত মাসের মতো", "Same as last month")} {taka(lastRounded, lang)}
              </button>
            )}
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setText(String(p))}
                className="min-h-10 rounded-full border border-line px-3.5 text-sm"
              >
                {taka(p, lang)}
              </button>
            ))}
          </div>

          {amount !== null && (
            <p
              className={`rounded-xl px-3 py-2 text-sm ${
                rest >= 0 ? "bg-[#eef6f1] text-[#0d6446]" : "bg-[#fdf0ed] text-[#a33a20]"
              }`}
            >
              {rest > 0 ? (
                <>
                  {lang === "en" ? (
                    <>
                      You can spend <b>{taka(rest, lang)}</b> more this month
                      {daysLeft > 0 && <>, about {taka(Math.floor(rest / daysLeft), lang)} a day</>}
                    </>
                  ) : (
                    <>
                      এ মাসে আরও <b>{taka(rest, lang)}</b> খরচ করতে পারবেন{daysLeft > 0 && <>, দিনে প্রায় {taka(Math.floor(rest / daysLeft), lang)}</>}
                    </>
                  )}
                </>
              ) : rest === 0 ? (
                t("এই বাজেটের পুরো টাকাই খরচ হয়ে গেছে", "You've already spent this whole budget")
              ) : (
                <>
                  {lang === "en" ? (
                    <>
                      You&rsquo;ve already spent <b>{taka(-rest, lang)}</b> more than this budget
                    </>
                  ) : (
                    <>
                      এই বাজেটের চেয়ে <b>{taka(-rest, lang)}</b> বেশি খরচ হয়ে গেছে
                    </>
                  )}
                </>
              )}
            </p>
          )}

          {error && (
            <p role="alert" className="text-sm font-semibold text-[#c2432b]">
              {error}
            </p>
          )}

          <div className="flex gap-2.5">
            {row.budget !== null && (
              <button
                type="button"
                disabled={pending}
                onClick={() => save(null)}
                className="min-h-12 flex-1 rounded-full border border-line font-semibold text-[#a33a20] disabled:opacity-60"
              >
                {t("বাজেট লাগবে না", "No budget")}
              </button>
            )}
            <button
              type="submit"
              disabled={pending}
              className="min-h-12 flex-[1.4] rounded-full bg-brand font-bold text-white disabled:opacity-60"
            >
              {pending
                ? t("সেভ হচ্ছে…", "Saving…")
                : row.budget === null
                  ? t("বাজেট ঠিক করুন", "Set budget")
                  : t("নতুন বাজেট রাখুন", "Update budget")}
            </button>
          </div>
        </form>
    </BudgetSheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function BudgetClient(props: import("react").ComponentProps<typeof BudgetView>) {
  useRememberScreen("budget", props);
  return <BudgetShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function BudgetRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="budget" fallback={children} view={(props: import("react").ComponentProps<typeof BudgetView>) => <BudgetShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function BudgetShown(props: import("react").ComponentProps<typeof BudgetView>) {
  return <BudgetView {...useWaitingItems(props, applyBudget)} />;
}
