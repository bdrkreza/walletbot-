"use client";

import { ArrowLeft, BadgePercent, Info, Store } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { usePendingRows, useRowActions } from "@/components/use-pending-rows";
import { catOf } from "@/lib/category-stats";
import { nameIn } from "@/lib/categories";
import { addDays } from "@/lib/challenges";
import { bn, money, shortDate } from "@/lib/format";
import { unitLabel } from "@/lib/prices";
import type { TxRow } from "@/lib/queries";
import { rememberShops } from "@/lib/recent-shops";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { cheaperAt, periodStart, SHOP_PERIODS, shopKey, shopTotals, type ShopPeriod, type ShopPurchase } from "@/lib/shops";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

interface Props {
  /** The year's expenses that have a shop. */
  rows: TxRow[];
  /** Spent with no shop written, in each period. */
  unnamed: Record<ShopPeriod, number>;
  purchases: ShopPurchase[];
  today: string;
  /** False while the shop's column hasn't been made. */
  ready: boolean;
}

/** Where the money went, shop by shop, and where the same thing cost less. */
function ShopsView({ rows: savedRows, unnamed, purchases, today, ready }: Props) {
  const t = useT();
  const lang = useLang();
  const [period, setPeriod] = useState<ShopPeriod>("month");
  const [open, setOpen] = useState<string | null>(null);

  const from = periodStart("year", today);
  const { rows: all, waiting } = usePendingRows(savedRows, from, addDays(today, 1));
  const actions = useRowActions(waiting);
  const start = periodStart(period, today);
  const inPeriod = useMemo(() => all.filter((r) => r.kind === "expense" && r.occurred_on >= start), [all, start]);
  const { shops, named } = shopTotals(inPeriod.map((r) => ({ kind: r.kind, amount: r.amount, occurred_on: r.occurred_on, shop: r.shop, category: catOf(r) })));
  const loose = unnamed[period] ?? 0;
  const cheaper = useMemo(() => cheaperAt(purchases), [purchases]);
  const opened = open ? shops.find((s) => shopKey(s.name) === open) : null;
  const openedRows = open ? inPeriod.filter((r) => r.shop && shopKey(r.shop) === open) : [];

  const LABEL: Record<ShopPeriod, string> = { month: t("এই মাস", "This month"), three: t("৩ মাস", "3 months"), year: t("এক বছর", "A year") };

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("দোকান ধরে খরচ", "Spending by shop")}</h2>
        <p className="text-xs text-slate-500">{t("কোথায় কত গেল, কোথায় দাম কম", "Where the money went, and where it's cheaper")}</p>
      </div>

      {!ready && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      <div role="radiogroup" aria-label={t("সময়", "Period")} className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
        {SHOP_PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={period === p}
            tabIndex={period === p ? 0 : -1}
            onClick={() => setPeriod(p)}
            className={`min-h-11 rounded-xl px-1 text-xs ${period === p ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
          >
            {LABEL[p]}
          </button>
        ))}
      </div>

      {shops.length === 0 ? (
        <div className={`${CARD} p-6 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <Store className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-900">{t("এখনও কোনো দোকান লেখা হয়নি", "No shops written yet")}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              "খরচ লেখার সময় \"দোকান বা জায়গা\" ঘরে নাম দিন, অথবা চ্যাটে বলুন \"স্বপ্ন থেকে চাল ৫ কেজি ৪২০\": দোকানের নাম আলাদা হয়ে যাবে। রসিদের ছবি দিলে দোকানের নামও পড়ে নেবে।",
              "Write the shop in the \"Shop or place\" field as you add an expense, or tell the chat \"rice 5 kg 420 from Shwapno\": the shop is picked out. A receipt photo gives the shop's name too.",
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-3xl border border-teal-200 bg-teal-50 p-4">
            <p className="text-xs font-semibold text-teal-800">{t(`${bn(shops.length, lang)}টি দোকানে খরচ`, `Spent at ${shops.length} shops`)}</p>
            <p className="font-num mt-1 text-2xl font-extrabold text-slate-900">{money(named)}</p>
            {loose > 0 && <p className="mt-1 text-[11px] text-slate-600">{t(`আরও ${money(loose)} খরচে দোকান লেখা নেই`, `${money(loose)} more has no shop written`)}</p>}
          </div>

          <section>
            <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("সবচেয়ে বেশি যেখানে", "Most spent at")}</h3>
            <div className={`${CARD} divide-y divide-slate-100`}>
              {shops.map((s) => (
                <button key={s.name} type="button" onClick={() => setOpen(shopKey(s.name))} className="block w-full bg-white px-4 py-3 text-left">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-bold text-slate-900">{s.name}</span>
                    <span className="font-num shrink-0 text-sm font-extrabold text-slate-900">{money(s.spent)}</span>
                  </span>
                  <span className="mt-0.5 flex justify-between gap-2 text-[11px] text-slate-500">
                    <span className="min-w-0 truncate">
                      {t(`${bn(s.visits, lang)} বার · গড়ে ${money(s.avg)}`, `${s.visits} ${s.visits === 1 ? "time" : "times"} · ${money(s.avg)} avg`)}
                      {s.top ? ` · ${nameIn(s.top, lang)}` : ""}
                    </span>
                    <span className="shrink-0">{shortDate(s.last, lang)}</span>
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                    <span className="block h-full rounded-full bg-teal-500" style={{ width: `${Math.max(2, Math.round(s.share * 100))}%` }} />
                  </span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {cheaper.length > 0 && (
        <section>
          <h3 className="mb-1.5 flex items-center gap-1 px-1 text-xs font-bold text-slate-500">
            <BadgePercent className="h-3.5 w-3.5" aria-hidden="true" />
            {t("কোথায় দাম কম", "Where it's cheaper")}
          </h3>
          <div className={`${CARD} divide-y divide-slate-100`}>
            {cheaper.map((c) => (
              <div key={`${c.item}|${c.unit}`} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-bold text-slate-900">{c.item}</p>
                  <p className="shrink-0 text-[11px] font-semibold text-emerald-700">
                    {t(`${unitLabel(c.unit, t)}-এ ${money(c.gap)} কম`, `${money(c.gap)} less a ${unitLabel(c.unit, t)}`)}
                  </p>
                </div>
                <ul className="mt-1 space-y-0.5">
                  {c.shops.map((s, i) => (
                    <li key={s.name} className="flex items-center justify-between gap-2 text-xs">
                      <span className={`min-w-0 truncate ${i === 0 ? "font-bold text-emerald-700" : "text-slate-600"}`}>
                        {s.name}
                        <span className="font-normal text-slate-500"> · {shortDate(s.date, lang)}</span>
                      </span>
                      <span className={`font-num shrink-0 ${i === 0 ? "font-bold text-emerald-700" : "text-slate-700"}`}>
                        {money(s.price)}/{unitLabel(c.unit, t)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "দামের তুলনা বাজারদরের খাতা থেকে: পরিমাণসহ লেখা একই জিনিস দুই দোকান থেকে কিনলে, প্রতিটা দোকানের শেষ দামটা পাশাপাশি দেখায়।",
          "Prices come from the price book: when the same thing, written with its quantity, was bought at two shops, each shop's latest price is set side by side.",
        )}
      </p>

      {opened && (
        <Sheet title={opened.name} onClose={() => setOpen(null)}>
          <div className="space-y-3 px-5 pb-5 pt-3">
            <p className="text-xs text-slate-600">
              {LABEL[period]} · {t(`${bn(opened.visits, lang)} বার`, `${opened.visits} times`)} · <span className="font-num font-bold text-slate-900">{money(opened.spent)}</span>
            </p>
            <div className={`${CARD} divide-y divide-slate-100`}>
              {openedRows.map((r) => (
                <SwipeRow key={r.id} onEdit={() => actions.edit(r)} onDelete={() => actions.remove(r)}>
                  <button type="button" onClick={() => actions.edit(r)} className="flex w-full items-center gap-3 bg-white px-4 py-3 text-left">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.category?.color ?? "#94a3b8" }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">{r.note || nameIn(catOf(r), lang)}</span>
                      <span className="block text-[11px] text-slate-500">
                        {nameIn(catOf(r), lang)} · {shortDate(r.occurred_on, lang)}
                      </span>
                    </span>
                    <span className="font-num shrink-0 text-sm font-bold text-slate-900">{money(r.amount)}</span>
                  </button>
                </SwipeRow>
              ))}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function ShopsClient(props: Props) {
  useRememberScreen("shops", props);
  // The shops written on any phone, offered in this one's add-entry sheet (lib/recent-shops).
  useEffect(() => {
    const newest = [...props.rows].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
    rememberShops(newest.map((r) => r.shop ?? "").filter(Boolean));
  }, [props.rows]);
  return <ShopsView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function ShopsRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="shops" fallback={children} view={(props: Props) => <ShopsView {...props} />} />;
}
