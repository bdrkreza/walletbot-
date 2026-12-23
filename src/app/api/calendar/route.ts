import { NextResponse } from "next/server";
import { readDeposits } from "@/app/[lang]/(app)/screen-data";
import { CALENDAR_DAYS, toIcs, type CalendarEvent } from "@/lib/bill-calendar";
import { nameIn } from "@/lib/categories";
import { money, todayDhaka } from "@/lib/format";
import { actionLang } from "@/lib/i18n-action";
import { tFor } from "@/lib/i18n";
import { getInstallments } from "@/lib/installments";
import { getOpenDebts } from "@/lib/queries";
import { getRecurring } from "@/lib/recurring";
import { createClient } from "@/lib/supabase/server";
import { upcoming, type Upcoming } from "@/lib/upcoming";

/**
 * The bills of the year ahead as a calendar file (lib/bill-calendar), for the phone's calendar:
 * repeating expenses, installments, dues with a pay-back date, savings schemes' days. Days gone
 * by are left out: a calendar reminds of what is to come.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const lang = await actionLang();
  const t = tFor(lang);
  const today = todayDhaka();
  const [recurring, installments, debts, saved] = await Promise.all([
    getRecurring(supabase),
    getInstallments(supabase),
    getOpenDebts(supabase),
    readDeposits(supabase).catch(() => ({ deposits: [] })),
  ]);
  const items = upcoming({ recurring: recurring.items, installments: installments.items, debts, deposits: saved.deposits }, today, CALENDAR_DAYS).filter((i) => !i.late);

  const summary = (i: Upcoming) => {
    // Named as /bills names it: a repeating bill by its note when it has one.
    const title = i.kind === "bill" ? i.note || nameIn(i.title, lang) : i.title;
    const label = {
      bill: t("বিল", "Bill"),
      emi: t("কিস্তি", "Installment"),
      pay: t("ধার শোধ", "Pay back"),
      get: t("টাকা পাবেন", "Money due to you"),
      save: t("DPS জমা", "DPS installment"),
      mature: t("সঞ্চয় থেকে আসবে", "From savings"),
    }[i.kind];
    return `${label}: ${title} · ${money(i.amount)}`;
  };
  const events: CalendarEvent[] = items.map((i) => ({ uid: i.key, date: i.date, summary: summary(i), description: i.kind === "bill" ? null : i.note }));

  const body = toIcs(events, { name: t("My Wallet: বিল", "My Wallet: bills"), now: new Date().toISOString() });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="my-wallet-bills.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
