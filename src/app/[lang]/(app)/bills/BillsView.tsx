"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowDownLeft, ArrowLeft, CalendarClock, CalendarPlus, ChevronRight, Landmark, PiggyBank, Users, type LucideIcon } from "lucide-react";
import FileLink from "@/components/FileLink";
import Link from "next/link";
import { nameIn } from "@/lib/categories";
import { bn, money, shortDate } from "@/lib/format";
import { tFor, type Lang } from "@/lib/i18n";
import { UPCOMING_DAYS, type Upcoming } from "@/lib/upcoming";
import type { Forecast } from "@/lib/forecast";
import ForecastCard from "./ForecastCard";

const LOOK: Record<Upcoming["kind"], { icon: LucideIcon; tile: string; href: string }> = {
  bill: { icon: CalendarClock, tile: "bg-indigo-50 text-indigo-600", href: "/recurring" },
  emi: { icon: Landmark, tile: "bg-sky-50 text-sky-700", href: "/emi" },
  pay: { icon: Users, tile: "bg-rose-50 text-rose-600", href: "/dues" },
  get: { icon: ArrowDownLeft, tile: "bg-emerald-50 text-emerald-700", href: "/dues" },
  save: { icon: PiggyBank, tile: "bg-pink-50 text-pink-600", href: "/deposits" },
  mature: { icon: PiggyBank, tile: "bg-emerald-50 text-emerald-700", href: "/deposits" },
};

/** Money coming in: a due paid back to you, or a savings scheme paying out. */
const incoming = (i: Upcoming) => i.kind === "get" || i.kind === "mature";

/** The list itself: totals on top, then what is late, what comes this week, and the rest. */
function BillsViewScreen({
  items,
  today,
  lang,
  forecast,
}: {
  items: Upcoming[];
  today: string;
  lang: Lang;
  /** What will be left at the month's end. Optional: a screen kept from before it existed has none. */
  forecast?: Forecast & { tracked: boolean };
}) {
  const t = tFor(lang);
  const week = new Date(`${today}T12:00:00Z`);
  week.setUTCDate(week.getUTCDate() + 7);
  const weekEnd = week.toISOString().slice(0, 10);
  const groups = [
    { title: t("সময় পেরিয়ে গেছে", "Past their day"), tone: "text-rose-700", rows: items.filter((i) => i.late) },
    { title: t("এই ৭ দিনে", "In the next 7 days"), tone: "text-slate-700", rows: items.filter((i) => !i.late && i.date <= weekEnd) },
    { title: t("তার পরে", "After that"), tone: "text-slate-700", rows: items.filter((i) => !i.late && i.date > weekEnd) },
  ].filter((g) => g.rows.length);

  const toPay = items.reduce((s, i) => (incoming(i) ? s : s + i.amount), 0);
  const toGet = items.reduce((s, i) => (incoming(i) ? s + i.amount : s), 0);
  const paying = items.filter((i) => !incoming(i)).length;

  const kindLabel = (i: Upcoming) =>
    i.kind === "bill" ? t("নিয়মিত বিল", "Repeating bill") : i.kind === "emi" ? t("কিস্তি", "Installment") : i.kind === "pay" ? t("ধার শোধ", "Pay back") : i.kind === "save" ? t("DPS কিস্তি", "DPS installment") : i.kind === "mature" ? t("সঞ্চয় থেকে আসবে", "From savings") : t("পাওনা", "To receive");
  const dayLabel = (i: Upcoming) => {
    const n = Math.round((Date.parse(`${i.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
    if (n === 0) return t("আজ", "Today");
    if (n === 1) return t("আগামীকাল", "Tomorrow");
    return n < 0 ? t(`${bn(-n, lang)} দিন আগে`, `${-n} ${n === -1 ? "day" : "days"} ago`) : t(`${bn(n, lang)} দিন পর`, `in ${n} days`);
  };

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("সামনের বিল", "Upcoming bills")}</h2>
        <p className="text-xs text-slate-600">{t(`আগামী ${bn(UPCOMING_DAYS, lang)} দিনের বিল, কিস্তি আর ধারের তারিখ`, `Bills, installments and dues in the next ${UPCOMING_DAYS} days`)}</p>
      </div>

      {forecast && forecast.days[0]?.date === today && <ForecastCard f={forecast} tracked={forecast.tracked} lang={lang} />}

      <div className="card-shadow grid grid-cols-2 gap-2 rounded-3xl border border-slate-900/6 bg-white p-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-600">{t(`হাতে রাখুন · ${bn(paying, lang)}টি`, `Keep ready · ${paying}`)}</p>
          <p className="font-num truncate text-xl font-extrabold text-rose-700">{money(toPay)}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-600">{t("পাওয়ার কথা", "Due to you")}</p>
          <p className="font-num truncate text-xl font-extrabold text-emerald-700">{money(toGet)}</p>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/70 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">{t(`আগামী ${bn(UPCOMING_DAYS, lang)} দিনে কিছু নেই`, `Nothing in the next ${UPCOMING_DAYS} days`)}</p>
          <p className="mt-1 text-xs text-slate-600">
            {t("নিয়মিত হিসাব, কিস্তি বা তারিখ দেওয়া ধার যোগ করলে এখানে দেখা যাবে।", "Repeating entries, installments and dues with a date show up here.")}
          </p>
          <Link href="/recurring" className="mt-3 inline-flex min-h-11 items-center rounded-full bg-emerald-600 px-4 text-xs font-bold text-white">
            {t("নিয়মিত বিল যোগ করুন", "Add a repeating bill")}
          </Link>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.title} className="space-y-1.5">
            <h3 className={`flex items-center justify-between px-1 text-xs font-bold ${g.tone}`}>
              {g.title}
              <span className="font-num">{money(g.rows.reduce((s, i) => (incoming(i) ? s : s + i.amount), 0))}</span>
            </h3>
            <ul className="card-shadow divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-900/6 bg-white">
              {g.rows.map((i) => {
                const look = LOOK[i.kind];
                return (
                  <li key={i.key}>
                    <Link href={look.href} className="flex min-h-14 items-center gap-3 px-3.5 py-2 transition hover:bg-slate-50">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${look.tile}`} aria-hidden="true">
                        <look.icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{i.kind === "bill" ? i.note || nameIn(i.title, lang) : i.title}</span>
                        <span className={`block truncate text-[11px] ${i.late ? "font-semibold text-rose-700" : "text-slate-600"}`}>
                          {kindLabel(i)} · {shortDate(i.date, lang)} · {dayLabel(i)}
                        </span>
                      </span>
                      <span className={`font-num shrink-0 text-sm font-extrabold ${incoming(i) ? "text-emerald-700" : "text-slate-900"}`}>
                        {incoming(i) ? "+" : ""}
                        {money(i.amount)}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {/* The year's bills into the phone's own calendar, with a reminder the evening before (lib/bill-calendar). */}
      <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
        <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <CalendarPlus className="h-4.5 w-4.5 text-indigo-600" aria-hidden="true" />
          {t("ফোনের ক্যালেন্ডারে নিন", "Put them in your calendar")}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          {t(
            "আগামী এক বছরের বিল, কিস্তি, ধারের তারিখ আর সঞ্চয়ের দিন একটা ফাইলে। Google Calendar বা ফোনের ক্যালেন্ডারে খুললে প্রতিটা দিন বসে যাবে, আগের দিন রাত ৯টায় মনে করিয়ে দেবে। কিছু বদলালে আবার নিন: পুরনোগুলো বদলে যাবে, দুবার বসবে না।",
            "The year's bills, installments, pay-back days and savings days in one file. Open it in Google Calendar or your phone's calendar and each day is put in, with a reminder at 9 pm the day before. Take it again after a change: the old ones are updated, not doubled.",
          )}
        </p>
        <FileLink href="/api/calendar" name="my-wallet-bills.ics" className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white">
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          {t("ক্যালেন্ডার ফাইল নিন", "Get the calendar file")}
        </FileLink>
      </section>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function BillsView(props: import("react").ComponentProps<typeof BillsViewScreen>) {
  useRememberScreen("bills", props);
  return <BillsViewScreen {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function BillsRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen={"bills"} fallback={children} view={(props: import("react").ComponentProps<typeof BillsViewScreen>) => <BillsViewScreen {...props} />} />;
}
