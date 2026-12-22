"use client";

import { ArrowLeft, ChevronDown, Search, ShoppingBasket, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { bn, dayLabel, money } from "@/lib/format";
import { priceBook, unitLabel, type ItemPrices, type Purchase } from "@/lib/prices";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

/**
 * The price book: what each thing bought by weight or count cost a kilo, a litre or a hali, the
 * last time and the times before, and whether it got dearer. Filled from the entries the chat
 * reads a quantity from ("চাল ৫ কেজি ৪২০"); nothing is typed here.
 */
function PricesView({ purchases, ready }: { purchases: Purchase[]; ready: boolean }) {
  const t = useT();
  const book = useMemo(() => priceBook(purchases), [purchases]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const shown = query.trim() ? book.filter((b) => b.item.toLowerCase().includes(query.trim().toLowerCase())) : book;

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("বাজারদর", "Prices")}</h2>
        <p className="text-xs text-slate-500">{t("যা কিনেছেন, কেজি-লিটার-হালিতে কত পড়েছে", "What you bought, by the kilo, litre or hali")}</p>
      </div>

      {book.length === 0 ? (
        <div className={`${CARD} p-5 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <ShoppingBasket className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-900">
            {ready ? t("এখনো কোনো দাম জমেনি", "No prices yet") : t("বাজারদর শিগগিরই চালু হবে", "Prices are coming soon")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              "চ্যাট বা ভয়েসে পরিমাণসহ বলুন, যেমন “চাল ৫ কেজি ৪২০ টাকা” বা “ডিম ২ হালি ১০০”। সেভ করলে এখানে কেজি বা হালিতে দাম উঠবে।",
              "Say the quantity in the chat or by voice, like “rice 5 kg 420 taka” or “eggs 2 hali 100”. Once saved, the price per kilo or hali shows here.",
            )}
          </p>
        </div>
      ) : (
        <>
          {book.length > 6 && (
            <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="sr-only">{t("খুঁজুন", "Search")}</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("জিনিসের নাম", "Item name")}
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
              />
            </label>
          )}
          <ul className={`${CARD} divide-y divide-slate-100`}>
            {shown.map((b) => (
              <Item key={`${b.item}|${b.unit}`} b={b} open={open === b.item} onToggle={() => setOpen(open === b.item ? null : b.item)} />
            ))}
            {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">{t("এই নামে কিছু নেই", "Nothing by that name")}</li>}
          </ul>
          <p className="px-1 text-[11px] text-slate-500">
            {t(
              "দাম ধরা হয় হিসাবের টাকা থেকে: হিসাবের টাকা বদলালে দামও বদলায়, মুছলে দামও মুছে যায়।",
              "Prices come from the entries' amounts: change an entry and its price follows; delete it and the price goes too.",
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** One thing: its latest price and the change, opening to every time it was bought. */
function Item({ b, open, onToggle }: { b: ItemPrices; open: boolean; onToggle: () => void }) {
  const t = useT();
  const lang = useLang();
  const per = unitLabel(b.unit, t);
  const up = b.change !== null && b.change > 0;
  const down = b.change !== null && b.change < 0;
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-slate-900">{b.item}</span>
          <span className="block truncate text-[11px] text-slate-500">
            {t(`শেষ কেনা ${dayLabel(b.latest.date, lang)}`, `Last bought ${dayLabel(b.latest.date, lang)}`)}
            {b.points.length > 1 && ` · ${t(`${bn(b.points.length, lang)} বার`, `${b.points.length} times`)}`}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="font-num block text-sm font-extrabold text-slate-900">
            {money(b.latest.price)}
            <span className="text-[11px] font-semibold text-slate-500">/{per}</span>
          </span>
          {b.change !== null && (
            <span className={`font-num inline-flex items-center gap-0.5 text-[11px] font-bold ${up ? "text-rose-600" : down ? "text-emerald-600" : "text-slate-500"}`}>
              {up ? <TrendingUp className="h-3 w-3" aria-hidden="true" /> : down ? <TrendingDown className="h-3 w-3" aria-hidden="true" /> : null}
              {b.change === 0
                ? t("আগের মতোই", "Same as before")
                : t(`${bn(Math.abs(b.change), lang)}% ${up ? "বেড়েছে" : "কমেছে"}`, `${up ? "up" : "down"} ${Math.abs(b.change)}%`)}
            </span>
          )}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-300 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="space-y-2 bg-slate-50 px-4 pb-3 pt-1">
          {b.points.length > 1 && (
            <p className="text-[11px] text-slate-500">
              {t(`সবচেয়ে কম ${money(b.low)}, সবচেয়ে বেশি ${money(b.high)} (প্রতি ${per})`, `Lowest ${money(b.low)}, highest ${money(b.high)} (per ${per})`)}
            </p>
          )}
          <ul className="divide-y divide-slate-200/70">
            {b.points.slice(0, 12).map((p, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-slate-800">{dayLabel(p.date, lang)}</span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {bn(Math.round(p.qty * 1000) / 1000, lang)} {per} · {money(p.amount)}
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                </span>
                <span className="font-num shrink-0 text-xs font-bold text-slate-900">
                  {money(p.price)}/{per}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function PricesClient(props: import("react").ComponentProps<typeof PricesView>) {
  useRememberScreen("prices", props);
  return <PricesView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function PricesRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="prices" fallback={children} view={(props: import("react").ComponentProps<typeof PricesView>) => <PricesView {...props} />} />;
}
