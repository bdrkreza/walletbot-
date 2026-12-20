"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { useParams } from "next/navigation";
import { ArrowDownRight, ArrowLeft, ArrowUpRight, Pencil, Receipt, Target } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useAppUI } from "@/components/AppUI";
import { IconByName } from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import CategoryForm from "@/components/CategoryForm";
import SwipeRow from "@/components/SwipeRow";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { catOf, change } from "@/lib/category-stats";
import { bn, currentMonth, money, monthRange, shortDate } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { radioKeys } from "@/lib/radio-keys";
import { useLocalEntries } from "@/lib/use-local-entries";
import WaitingBadge from "@/components/WaitingBadge";
import { usePendingRows, useRowActions } from "@/components/use-pending-rows";
import { walletLabel, walletMeta } from "@/lib/wallets";

type View = "types" | "daily";

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";

/** One shade of the category's colour per type, darkest first, so they differ in lightness too. */
function shade(color: string, i: number) {
  if (i === 0) return `color-mix(in oklab, ${color} 72%, #000)`;
  if (i === 1) return color;
  const white = [0, 0, 32, 55, 72][Math.min(i, 4)];
  return `color-mix(in oklab, ${color}, #fff ${white}%)`;
}

function CategoryDetailView({
  name,
  kind,
  month,
  monthLabel,
  rows: serverRows,
  lastMonth,
  budget,
  days,
  today,
}: {
  name: string;
  kind: "expense" | "income";
  month: string | null;
  monthLabel: string;
  rows: TxRow[];
  lastMonth: number;
  budget: number | null;
  /** Days in the month, and how many of them have passed (all, for a past month). */
  days: number;
  today: number;
}) {
  const { toast } = useAppUI();
  // This category's entries in the month, from the copy kept on the phone when it is as new
  // (lib/use-local-entries; the server sends only this category's, the copy has the whole month).
  const kept = useLocalEntries(month ?? currentMonth(), serverRows);
  // With what waits on this phone to be sent laid over (components/use-pending-rows).
  const { rows: all, waiting } = usePendingRows(kept, ...monthRange(month ?? currentMonth()));
  const rows = useMemo(() => all.filter((r) => r.kind === kind && catOf(r) === name), [all, kind, name]);
  const rowActions = useRowActions(waiting);
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const label = nameIn(name, lang);
  const [view, setView] = useState<View>("types");
  const [editing, setEditing] = useState(false);
  const color = catalog.colorFor(name);
  const icon = catalog.styleFor(name).icon;
  const own = catalog.custom.find((c) => c.name === name);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const diff = change(total, lastMonth);
  const isExpense = kind === "expense";
  const pct = budget ? (total / budget) * 100 : null;
  const back = `/categories${month ? `?m=${month}` : ""}`;

  // Daily totals for the bar chart.
  const daily = Array.from({ length: days }, () => 0);
  for (const r of rows) daily[Number(r.occurred_on.slice(8, 10)) - 1] += r.amount;
  const peak = Math.max(...daily, 1);
  const peakDay = daily.indexOf(peak) + 1;
  const activeDays = daily.filter((v) => v > 0).length;

  // Totals per type; entries without one share a "সাধারণ" row.
  const byType = new Map<string | null, { total: number; count: number }>();
  for (const r of rows) {
    const key = catalog.subName(name, r.sub) ? r.sub : null;
    const cur = byType.get(key) ?? { total: 0, count: 0 };
    cur.total += r.amount;
    cur.count += 1;
    byType.set(key, cur);
  }
  const types = [...byType.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .map(([id, s], i) => ({ id, ...s, name: catalog.subName(name, id, lang) ?? t("সাধারণ", "General"), color: shade(color, i) }));
  const unused = catalog.subsOf(name).filter((s) => !byType.has(s.id));

  // Transactions by day, newest first (rows already come that way).
  const byDay: { date: string; rows: TxRow[]; total: number }[] = [];
  for (const r of rows) {
    const last = byDay[byDay.length - 1];
    if (last?.date === r.occurred_on) {
      last.rows.push(r);
      last.total += r.amount;
    } else byDay.push({ date: r.occurred_on, rows: [r], total: r.amount });
  }

  const headBtn = "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-slate-700 card-shadow transition hover:bg-slate-50";
  const views: [View, string][] = [
    ["types", isExpense ? t("কোথায় গেল টাকা", "Where it went") : t("কোথা থেকে এল", "Where it came from")],
    ["daily", t("কোন দিনে", "By day")],
  ];

  return (
    <div className="space-y-4 px-4 pb-6 pt-3.5">
      {/* A light wash of the category's colour behind the top; mixed with the card colour, so dark mode gets a dark wash. */}
      <div
        className="-mx-4 -mt-3.5 space-y-4 rounded-b-4xl px-4 pb-6 pt-3.5"
        style={{ background: `color-mix(in oklab, ${color} 16%, var(--card))` }}
      >
        <div className="flex items-center justify-between">
          <Link href={back} aria-label={t("সব খাতে ফিরুন", "Back to categories")} className={headBtn}>
            <ArrowLeft className="h-4.5 w-4.5" />
          </Link>
          <span className="text-[13px] font-bold text-slate-700">{monthLabel}</span>
          {own ? (
            <button type="button" onClick={() => setEditing(true)} aria-label={t(`${name} বদলান`, `Edit ${label}`)} className={headBtn}>
              <Pencil className="h-4 w-4" />
            </button>
          ) : (
            <span className="h-11 w-11" aria-hidden="true" />
          )}
        </div>

        {/* The month in one look: what, how much, and against last month */}
        <section className="flex flex-col items-center text-center">
          <span className="mb-2 flex h-16 w-16 items-center justify-center rounded-[22px] text-white" style={{ background: color }} aria-hidden="true">
            <IconByName icon={icon} className="h-7 w-7" />
          </span>
          <h2 className="max-w-full truncate text-lg font-bold text-slate-900">{label}</h2>
          <p className="font-num text-4xl font-extrabold leading-tight tracking-tight text-slate-900">{money(total)}</p>
          <p className="font-num flex flex-wrap items-center justify-center gap-x-1.5 text-[13px] text-slate-600">
            <span>{t(`${bn(rows.length)}টি লেনদেন`, `${bn(rows.length, lang)} transactions`)}</span>
            {rows.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {t("গড়", "avg")} {money(total / rows.length)}
                </span>
              </>
            )}
            {diff !== null && Math.round(diff) !== 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5">
                  {diff < 0 ? <ArrowDownRight className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                  {lang === "en"
                    ? `${Math.abs(Math.round(diff))}% ${diff < 0 ? "less" : "more"} than last month`
                    : `গত মাসের চেয়ে ${bn(Math.abs(Math.round(diff)))}% ${diff < 0 ? "কম" : "বেশি"}`}
                </span>
              </>
            )}
          </p>

          {budget && pct !== null ? (
            <div className="mt-3 w-full max-w-64">
              <div
                className="h-2 overflow-hidden rounded-full bg-slate-200"
                role="img"
                aria-label={t(`বাজেটের ${bn(Math.round(pct))}% খরচ হয়েছে`, `${Math.round(pct)}% of budget spent`)}
              >
                <div
                  className={`h-full rounded-full ${pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
              <p className="font-num mt-1.5 text-xs text-slate-600">
                {total <= budget ? (
                  <>
                    {t("সীমা", "Limit")} {money(budget)} · {t("বাকি", "left")} <b className="text-slate-900">{money(budget - total)}</b>
                  </>
                ) : lang === "en" ? (
                  <>
                    <b className="text-rose-600">{money(total - budget)}</b> over the {money(budget)} limit
                  </>
                ) : (
                  <>
                    {money(budget)} সীমার চেয়ে <b className="text-rose-600">{money(total - budget)}</b> বেশি
                  </>
                )}
              </p>
            </div>
          ) : null}
        </section>
      </div>

      {/* One card, two views: by type or by day */}
      <section className={`${CARD} space-y-3.5 px-4 pb-4 pt-3`}>
        <div
          role="radiogroup"
          aria-label={t("দেখুন", "View")}
          onKeyDown={(e) => radioKeys(e)}
          className="flex gap-1 rounded-2xl bg-slate-100 p-1"
        >
          {views.map(([key, text]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={view === key}
              tabIndex={view === key ? 0 : -1}
              onClick={() => setView(key)}
              className={`h-9.5 flex-1 rounded-xl text-[13px] transition ${
                view === key ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-500 hover:text-slate-800"
              }`}
            >
              {text}
            </button>
          ))}
        </div>

        {view === "types" && (
          <>
            {types.length === 0 && unused.length === 0 && (
              <p className="py-4 text-center text-xs text-slate-500">{t("এই খাতে কোনো ধরন নেই", "This category has no types")}</p>
            )}
            {types.length > 0 && (
              <>
                <div
                  className="flex h-3.5 gap-0.75 overflow-hidden rounded-full"
                  role="img"
                  aria-label={types.map((s) => `${s.name} ${Math.round((s.total / total) * 100)}%`).join(", ")}
                >
                  {types.map((s) => (
                    <span key={s.id ?? "none"} style={{ width: `${(s.total / total) * 100}%`, background: s.color }} />
                  ))}
                </div>
                <ul className="space-y-2.5">
                  {types.map((s) => (
                    <li key={s.id ?? "none"} className="flex items-center gap-2.5 text-sm">
                      <span className="h-3 w-3 shrink-0 rounded" style={{ background: s.color }} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">
                        {s.name} <span className="font-num text-xs font-normal text-slate-500">×{bn(s.count, lang)}</span>
                      </span>
                      <span className="font-num shrink-0 font-extrabold text-slate-900">{money(s.total)}</span>
                      <span className="font-num w-10 shrink-0 text-right text-xs text-slate-500">{Math.round((s.total / total) * 100)}%</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {unused.length > 0 && (
              <p className={`text-xs text-slate-500 ${types.length > 0 ? "border-t border-slate-100 pt-2.5" : ""}`}>
                {isExpense ? t("এই মাসে খরচ হয়নি: ", "Nothing spent this month: ") : t("এই মাসে আয় হয়নি: ", "Nothing earned this month: ")}
                {unused.map((s) => nameIn(s.name, lang)).join(", ")}
              </p>
            )}
          </>
        )}

        {view === "daily" && (
          <div>
            <div className="flex h-30 items-end gap-0.75" role="img" aria-label={t("দিনভিত্তিক চার্ট", "Daily chart")}>
              {daily.map((v, i) => (
                <div key={i} className="group relative flex h-full flex-1 items-end">
                  <div
                    className="w-full rounded-t-sm transition-opacity group-hover:opacity-80"
                    style={{
                      height: v ? `${Math.max((v / peak) * 100, 6)}%` : "3px",
                      background: v ? color : i < today ? "var(--color-slate-200)" : "var(--color-slate-100)",
                    }}
                    title={v ? t(`${bn(i + 1)} তারিখ: ${money(v)}`, `Day ${i + 1}: ${money(v)}`) : undefined}
                  />
                </div>
              ))}
            </div>
            <div className="font-num mt-1.5 flex justify-between text-[11px] text-slate-500">
              <span>{bn(1, lang)}</span>
              <span>{bn(Math.ceil(days / 2), lang)}</span>
              <span>{bn(days, lang)}</span>
            </div>
            {activeDays > 0 && (
              <p className="font-num mt-2.5 text-xs text-slate-500">
                {lang === "en"
                  ? `${activeDays} of ${today} days · most on day ${peakDay}, ${money(peak)}`
                  : `${bn(today)} দিনে ${bn(activeDays)} দিন ${isExpense ? "খরচ" : "আয়"} · সবচেয়ে বেশি ${bn(peakDay)} তারিখে, ${money(peak)}`}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-2">
        <Stat label={t("লেনদেন", "Transactions")} value={t(`${bn(rows.length)}টি`, bn(rows.length, lang))} />
        <Stat label={t("গড়", "Average")} value={money(rows.length ? total / rows.length : 0)} />
        <Stat label={t("দিনে গড়", "Daily average")} value={money(today ? total / today : 0)} />
      </div>

      {!budget && isExpense && (
        <Link
          href="/budget"
          className="flex min-h-13 items-center gap-2.5 rounded-2xl border-[1.5px] border-dashed border-slate-300 px-3.5 text-sm font-semibold text-emerald-700 transition hover:bg-slate-50"
        >
          <Target className="h-4.5 w-4.5" /> {t("এই খাতে মাসিক সীমা দিন", "Set a monthly limit for this category")}
          <span className="ml-auto text-slate-400" aria-hidden="true">
            ›
          </span>
        </Link>
      )}

      <h3 className="px-0.5 pt-1 text-[15px] font-bold text-slate-900">
        {t("লেনদেন", "Transactions")} <span className="font-num text-sm font-semibold text-slate-500">{bn(rows.length, lang)}</span>
      </h3>

      {rows.length === 0 ? (
        <div className={`${CARD} p-8 text-center`}>
          <Receipt className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-xs font-bold text-slate-700">{t("এই মাসে এই খাতে কোনো লেনদেন নেই", "No transactions in this category this month")}</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {byDay.map((d) => (
            <div key={d.date}>
              <div className="font-num flex justify-between px-0.5 pb-1.5 text-xs font-semibold text-slate-500">
                <span>{shortDate(d.date, lang)}</span>
                <span>{money(d.total)}</span>
              </div>
              <div className={`${CARD} divide-y divide-slate-100 overflow-hidden rounded-2xl px-3.5`}>
                {d.rows.map((r) => {
                  const w = walletMeta(r.wallet);
                  const sub = catalog.subName(name, r.sub, lang);
                  const edit = () => rowActions.edit(r);
                  return (
                    // Tap or push right to edit; push left to delete (still asked first).
                    <SwipeRow key={r.id} onEdit={edit} onDelete={() => rowActions.remove(r)}>
                      <button type="button" onClick={edit} className="group flex w-full items-center gap-3 py-3 text-left">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">{r.note || label}</p>
                          <span className="mt-0.5 flex items-center gap-1.5">
                            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${w.badge}`}>{walletLabel(w, lang)}</span>
                            {waiting.has(r.id) && <WaitingBadge item={waiting.get(r.id)?.item} />}
                            {sub && <span className="truncate text-xs text-slate-500">{sub}</span>}
                          </span>
                        </div>
                        <span className={`font-num shrink-0 text-[15px] font-extrabold ${isExpense ? "text-rose-600" : "text-emerald-600"}`}>
                          {isExpense ? "-" : "+"}
                          {money(r.amount)}
                        </span>
                        <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-blue-600" aria-hidden="true" />
                      </button>
                    </SwipeRow>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && own && (
        <CategoryForm
          kind={own.kind}
          initial={own}
          onClose={() => setEditing(false)}
          onSaved={(_, message) => {
            setEditing(false);
            toast(message);
          }}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-900/6 bg-white px-3 py-2.5">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-num truncate text-[15px] font-extrabold text-slate-900">{value}</p>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function CategoryDetailClient(props: import("react").ComponentProps<typeof CategoryDetailView>) {
  const { slug } = useParams<{ slug: string }>();
  useRememberScreen(`category:${slug}`, props);
  return <CategoryDetailView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function CategoryDetailRecall({ children }: { children: import("react").ReactNode }) {
  const { slug } = useParams<{ slug: string }>();
  return <Recall screen={`category:${slug}`} fallback={children} view={(props: import("react").ComponentProps<typeof CategoryDetailView>) => <CategoryDetailView {...props} />} />;
}
