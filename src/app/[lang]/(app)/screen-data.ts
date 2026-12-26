import { getCatalog } from "@/lib/custom-categories";
import { byCategory, eventRows, getEventBudgets } from "@/lib/events";
import { currentMonth, isDate, isMonth, monthLabel, monthRange, shiftMonth, todayDhaka, weekdayLine } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { getInstallments } from "@/lib/installments";
import {
  getBudgets,
  getChatHistory,
  getDebtMovesBetween,
  getOpenDebts,
  getSettings,
  getSettledDebts,
  getTransactions,
  getTransactionsBetween,
  getTransfersBetween,
  getWalletTotals,
  missingColumn,
  missingTable,
  type TxRow,
} from "@/lib/queries";
import { getRecurring } from "@/lib/recurring";
import { isStandIn } from "@/lib/split-names";
import { userName } from "@/lib/user";
import { summarizeRows } from "@/lib/dashboard-summary";
import type { createClient } from "@/lib/supabase/server";
import { upcoming } from "@/lib/upcoming";
import { findRepeats, REPEAT_MONTHS } from "@/lib/repeats";
import { forecast, forecastItems, horizon, usualDay } from "@/lib/forecast";
import type { WalletId } from "@/lib/wallets";
import type AnalyticsClient from "./dashboard/AnalyticsClient";
import type { Preset } from "./dashboard/AnalyticsClient";
import type BalanceClient from "./balance/BalanceClient";
import type BillsView from "./bills/BillsView";
import type BudgetClient from "./budget/BudgetClient";
import type { BudgetRow } from "./budget/BudgetClient";
import type CalendarClient from "./calendar/CalendarClient";
import type CategoriesClient from "./categories/CategoriesClient";
import type ChatClient from "./chat/ChatClient";
import type { ChatContext } from "./chat/ChatClient";
import type { Usage } from "./categories/DeleteDialog";
import type DuesClient from "./dues/DuesClient";
import type EmiClient from "./emi/EmiClient";
import type EventsClient from "./events/EventsClient";
import type { EventView } from "./events/EventsClient";
import type GoalsClient from "./goals/GoalsClient";
import type { Goal } from "./goals/GoalsClient";
import type RecurringClient from "./recurring/RecurringClient";
import type SplitClient from "./split/SplitClient";
import type { PastSplit, SplitPrefill } from "./split/SplitClient";
import type VoiceClient from "./voice/VoiceClient";
import type WorthClient from "./worth/WorthClient";
import type ZakatClient from "./zakat/ZakatClient";
import type PricesClient from "./prices/PricesClient";
import type DepositsClient from "./deposits/DepositsClient";
import { catOf } from "@/lib/category-stats";
import type ChallengesClient from "./challenges/ChallengesClient";
import type ShoppingClient from "./shopping/ShoppingClient";
import type TaxClient from "./tax/TaxClient";
import type RemittanceClient from "./remittance/RemittanceClient";
import type FamilyClient from "./family/FamilyClient";
import type WarrantyClient from "./warranty/WarrantyClient";
import { isMetal, readRates, zakatMetals, type MetalRates } from "@/lib/gold";
import type { Warranty } from "@/lib/warranty";
import type WishlistClient from "./wishlist/WishlistClient";
import type PowerClient from "./power/PowerClient";
import type TripClient from "./trip/TripClient";
import type ShopsClient from "./shops/ShopsClient";
import type HabitsClient from "./habits/HabitsClient";
import type BusinessClient from "./business/BusinessClient";
import { BIZ_MONTHS, bizParties, isBizKind, type BizEntry, type PartyCarry } from "@/lib/business";
import type ReviewClient from "./review/ReviewClient";
import type CategoryDetailClient from "./categories/[slug]/CategoryDetailClient";
import { reviewYear } from "@/lib/year-review";
import { periodStart, SHOP_PERIODS, type ShopPeriod, type ShopPurchase } from "@/lib/shops";
import { cleanPeople, type RunningTrip, type Trip } from "@/lib/trip";
import type HomeClient from "./HomeClient";
import { dueReminders } from "@/lib/dues";
import { monthSummary, SUMMARY_DAYS } from "@/lib/month-summary";
import { UNUSUAL_DAYS, unusualSpending } from "@/lib/unusual";
import { weekOf } from "@/lib/insights";
import { NO_WALLET_STATE } from "@/lib/queries";
import type { Reading } from "@/lib/power";
import type { Wish, WishState } from "@/lib/wishlist";
import { findRestock, RESTOCK_DAYS, type Restock, type RestockRow } from "@/lib/restock";
import type { LedgerEntry } from "@/lib/ledger";
import type { Remittance } from "@/lib/remittance";
import { incomeYearOf, rulesFor, schemeInvestment } from "@/lib/tax";
import { unitPrices, type ShoppingItem } from "@/lib/shopping";
import { isUnit } from "@/lib/prices";
import { isChallengeKind, type Challenge, type DaySpend } from "@/lib/challenges";
import { isDepositKind, type Deposit, type Payout } from "@/lib/deposits";
import type { Purchase } from "@/lib/prices";
import type { Asset } from "./worth/WorthClient";
import type YearClient from "./year/YearClient";

/**
 * What each main screen is drawn from, worked out on the server: used by the screen's page, and by
 * warmScreens (warm-actions.ts), which hands the same to the phone after login, for the screens
 * it hasn't kept yet, so even the first visit to one opens at once. Each takes the address's
 * choices (a month, a range); left out, the screen's plain view.
 * Called after createClient(), so the clock is read at request time.
 */
type Db = Awaited<ReturnType<typeof createClient>>;
type Props<C> = C extends (props: infer P) => unknown ? (P extends { data: Promise<infer D> } ? D : P) : never;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;

const lastDayOf = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};

/** How many settled dues come at first, and with "show older" (`?old=1`). */
const RECENT_DUES = 20;
const OLDER_DUES = 500;

export async function duesData(supabase: Db, older = false): Promise<Props<typeof DuesClient>> {
  const [open, settled] = await Promise.all([getOpenDebts(supabase), getSettledDebts(supabase, older ? OLDER_DUES : RECENT_DUES)]);
  return {
    today: todayDhaka(),
    moreSettled: !older && settled.length >= RECENT_DUES,
    debts: [...open.map((d) => ({ ...d, settled: false })), ...settled.map((d) => ({ ...d, settled: true }))],
  };
}

export const BALANCE_RANGES = [30, 90, 365] as const;

export async function balanceData(supabase: Db, d?: string): Promise<Props<typeof BalanceClient>> {
  const days = BALANCE_RANGES.find((r) => String(r) === d) ?? 30;
  const today = todayDhaka();
  const from = addDays(today, -(days - 1));

  const { totals } = await getWalletTotals(supabase);
  const tracked = Object.keys(totals) as WalletId[];
  if (tracked.length === 0) return { days, points: [], tracked: false };

  const [rows, moves, dues] = await Promise.all([
    getTransactionsBetween(supabase, addDays(from, 1), addDays(today, 1)),
    getTransfersBetween(supabase, addDays(from, 1), addDays(today, 1)),
    getDebtMovesBetween(supabase, addDays(from, 1), addDays(today, 1)),
  ]);
  const isTracked = (w: WalletId) => tracked.includes(w);
  const net = new Map<string, number>();
  const add = (date: string, n: number) => net.set(date, (net.get(date) ?? 0) + n);
  for (const r of rows) if (isTracked(r.wallet)) add(r.occurred_on, r.kind === "income" ? r.amount : -r.amount);
  for (const x of moves) {
    if (isTracked(x.to)) add(x.occurred_on, x.amount);
    if (isTracked(x.from)) add(x.occurred_on, -x.amount);
  }
  for (const m of dues) if (isTracked(m.wallet)) add(m.date, m.amount);

  let balance = tracked.reduce((a, w) => a + (totals[w] ?? 0), 0);
  const points: { date: string; balance: number }[] = [];
  for (let date = today; date >= from; date = addDays(date, -1)) {
    points.push({ date, balance: Math.round(balance) });
    balance -= net.get(date) ?? 0;
  }
  return { days, points: points.reverse(), tracked: true };
}

function spentByCategory(rows: TxRow[]) {
  const spent = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    const name = r.category?.name ?? "অন্যান্য";
    spent.set(name, (spent.get(name) ?? 0) + r.amount);
  }
  return spent;
}

export async function budgetData(supabase: Db, lang: Lang, m?: string): Promise<Props<typeof BudgetClient>> {
  const month = isMonth(m) ? m : currentMonth();
  const [budgets, rows, lastRows, settings, catalog] = await Promise.all([
    getBudgets(supabase),
    getTransactions(supabase, month),
    getTransactions(supabase, shiftMonth(month, -1)),
    getSettings(supabase),
    getCatalog(),
  ]);

  const spent = spentByCategory(rows);
  const lastSpent = spentByCategory(lastRows);

  const data: BudgetRow[] = catalog.names("expense").map((name) => ({
    name,
    color: catalog.colorFor(name),
    budget: budgets[name] ?? null,
    spent: spent.get(name) ?? 0,
    lastMonth: lastSpent.get(name) ?? 0,
  }));

  // Days left in the month, today included; none for another month.
  const [y, mo, d] = todayDhaka().split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const daysLeft = month === currentMonth() ? daysInMonth - d + 1 : 0;

  const sum = (list: Map<string, number>) => [...list.values()].reduce((a, b) => a + b, 0);

  return {
    rows: data,
    monthLabel: monthLabel(month, lang),
    daysLeft,
    monthlyBudget: settings.monthlyBudget,
    totalSpent: sum(spent),
    lastTotalSpent: sum(lastSpent),
    salary: { amount: settings.salaryAmount, day: settings.salaryDay },
    settingsMissing: settings.missing,
  };
}

export async function calendarData(supabase: Db, m?: string): Promise<Props<typeof CalendarClient>> {
  const month = isMonth(m) ? m : currentMonth();
  const rows = (await getTransactions(supabase, month)).filter((r) => r.kind === "expense");
  return { month, rows, today: todayDhaka() };
}

export async function yearData(supabase: Db, y?: string): Promise<Props<typeof YearClient>> {
  const thisYear = Number(todayDhaka().slice(0, 4));
  const year = /^\d{4}$/.test(y ?? "") && Number(y) >= 2000 && Number(y) <= thisYear ? Number(y) : thisYear;
  const rows = await getTransactionsBetween(supabase, `${year}-01-01`, `${year + 1}-01-01`);
  return { year, thisYear, rows };
}

/** Longest range the dashboard will load, in days. */
const MAX_DAYS = 400;

export async function dashboardData(
  supabase: Db,
  lang: Lang,
  { m, from, to }: { m?: string; from?: string; to?: string } = {},
): Promise<Props<typeof AnalyticsClient>> {
  const today = todayDhaka();
  const now = currentMonth();

  // The range shown, both ends included: a chosen from–to, else a month (this one up to today).
  let start: string;
  let end: string;
  if (isDate(from) && isDate(to)) {
    [start, end] = from <= to ? [from, to] : [to, from];
    if (daysBetween(start, end) > MAX_DAYS) start = addDays(end, -(MAX_DAYS - 1));
  } else {
    const month = isMonth(m) ? m : now;
    start = `${month}-01`;
    end = month === now ? today : lastDayOf(month);
  }
  const days = daysBetween(start, end);
  // Compared with the same number of days just before.
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(days - 1));

  const [rows, prevRows, catalog] = await Promise.all([
    getTransactionsBetween(supabase, start, addDays(end, 1)),
    getTransactionsBetween(supabase, prevStart, start),
    getCatalog(),
  ]);

  const summarize = (kind: TxRow["kind"]) => summarizeRows(rows, prevRows, kind, catalog, lang);

  const lastMonth = shiftMonth(now, -1);
  const presets: Preset[] = [
    { id: "today", href: `/dashboard?from=${today}&to=${today}`, start: today, end: today },
    { id: "week", href: `/dashboard?from=${addDays(today, -6)}&to=${today}`, start: addDays(today, -6), end: today },
    { id: "month", href: "/dashboard", start: `${now}-01`, end: today },
    { id: "last", href: `/dashboard?m=${lastMonth}`, start: `${lastMonth}-01`, end: lastDayOf(lastMonth) },
  ];

  return {
    data: { start, end, days, today, presets, expense: summarize("expense"), income: summarize("income") },
  };
}

export async function goalsData(supabase: Db): Promise<Props<typeof GoalsClient>> {
  const { data, error } = await supabase.from("goals").select("id, name, target, saved, deadline, color").order("created_at");
  if (error && !missingTable(error)) throw new Error(error.message);
  const goals: Goal[] = (data ?? []).map((g) => ({
    id: g.id as string,
    name: g.name as string,
    target: Number(g.target),
    saved: Number(g.saved),
    deadline: (g.deadline as string | null) ?? null,
    color: g.color as string,
  }));
  return { goals, missing: !!error, today: todayDhaka() };
}

export async function emiData(supabase: Db): Promise<Props<typeof EmiClient>> {
  const { items, missing } = await getInstallments(supabase);
  return { items, missing, today: todayDhaka() };
}

export async function recurringData(supabase: Db): Promise<Props<typeof RecurringClient>> {
  const today = todayDhaka();
  const [{ items, missing }, rows] = await Promise.all([
    getRecurring(supabase),
    getTransactionsBetween(supabase, `${shiftMonth(today.slice(0, 7), -(REPEAT_MONTHS - 1))}-01`, addDays(today, 1)),
  ]);
  // Spending that comes every month and no repeating entry covers yet (lib/repeats).
  const repeats = findRepeats(
    rows.filter((r) => r.kind === "expense").map((r) => ({ date: r.occurred_on, amount: r.amount, category: catOf(r), sub: r.sub, note: r.note, wallet: r.wallet })),
    today,
    items,
  );
  return { items, missing, today, repeats };
}

export async function eventsData(supabase: Db): Promise<Props<typeof EventsClient>> {
  const today = todayDhaka();
  const { items, missing } = await getEventBudgets(supabase);

  // One read covering every event's days.
  let rows: Awaited<ReturnType<typeof getTransactionsBetween>> = [];
  if (items.length) {
    const from = items.reduce((m, e) => (e.startOn < m ? e.startOn : m), items[0].startOn);
    const to = items.reduce((m, e) => (e.endOn > m ? e.endOn : m), items[0].endOn);
    rows = await getTransactionsBetween(supabase, from, addDays(to, 1));
  }
  const events: EventView[] = items.map((e) => {
    const mine = eventRows(e, rows);
    return { ...e, spent: mine.reduce((s, r) => s + r.amount, 0), count: mine.length, cats: byCategory(mine).slice(0, 4) };
  });
  return { events, missing, today };
}

/** The savings schemes (/deposits), oldest first; `missing` while the table's migration hasn't run. */
export async function readDeposits(supabase: Db): Promise<{ deposits: Deposit[]; missing: boolean }> {
  const { data, error } = await supabase.from("deposits").select("id, kind, name, amount, rate, start_on, months, every, tax, closed").order("created_at");
  if (error) {
    if (missingTable(error)) return { deposits: [], missing: true };
    throw new Error(error.message);
  }
  const deposits = (data ?? [])
    .filter((d) => isDepositKind(d.kind))
    .map((d) => ({
      id: d.id as string,
      kind: d.kind as Deposit["kind"],
      name: d.name as string,
      amount: Number(d.amount),
      rate: Number(d.rate),
      start: d.start_on as string,
      months: Number(d.months),
      every: Number(d.every) as Payout,
      tax: Number(d.tax),
      closed: !!d.closed,
    }));
  return { deposits, missing: false };
}

export async function depositsData(supabase: Db): Promise<Props<typeof DepositsClient>> {
  const { deposits, missing } = await readDeposits(supabase);
  return { deposits, missing, today: todayDhaka() };
}

/**
 * The assets, with a gold or silver one's weight and metal (lib/gold), and the rates set for
 * today. Before the gold migration has run, the assets come without weights and there are no rates.
 */
async function readAssets(supabase: Db): Promise<{ list: Asset[]; missing: boolean; rates: MetalRates; ratesOn: string | null }> {
  let assets = await supabase.from("assets").select("id, name, kind, amount, vori, metal").order("created_at");
  if (assets.error && (missingColumn(assets.error, "vori") || missingColumn(assets.error, "metal"))) {
    assets = (await supabase.from("assets").select("id, name, kind, amount").order("created_at")) as typeof assets;
  }
  if (assets.error && !missingTable(assets.error)) throw new Error(assets.error.message);
  const rates = await supabase.from("metal_rates").select("rates, set_on").maybeSingle();
  const list: Asset[] = (assets.data ?? []).map((a) => ({
    id: a.id as string,
    name: a.name as string,
    kind: a.kind as Asset["kind"],
    amount: Number(a.amount),
    vori: a.vori == null ? null : Number(a.vori),
    metal: isMetal(a.metal) ? a.metal : null,
  }));
  return { list, missing: !!assets.error, rates: rates.error ? {} : readRates(rates.data?.rates), ratesOn: (rates.data?.set_on as string | undefined) ?? null };
}

export async function worthData(supabase: Db): Promise<Props<typeof WorthClient>> {
  const [owned, wallets, debts, saved] = await Promise.all([
    readAssets(supabase),
    getWalletTotals(supabase),
    getOpenDebts(supabase),
    readDeposits(supabase).catch(() => ({ deposits: [] as Deposit[], missing: true })),
  ]);
  const list = owned.list;
  let toReceive = 0;
  let toPay = 0;
  for (const d of debts) {
    if (d.direction === "lent") toReceive += d.amount;
    else toPay += d.amount;
  }
  return { assets: list, missing: owned.missing, wallets: wallets.totals, toReceive, toPay, deposits: saved.deposits, today: todayDhaka(), rates: owned.rates, ratesOn: owned.ratesOn };
}

export async function billsData(supabase: Db, lang: Lang): Promise<Props<typeof BillsView>> {
  const today = todayDhaka();
  const end = horizon(today);
  // The days a usual day's spending is worked out from (lib/forecast), this month's start included.
  const back = addDays(today, -60);
  const [recurring, installments, debts, saved, wallets, settings, recent, first] = await Promise.all([
    getRecurring(supabase),
    getInstallments(supabase),
    getOpenDebts(supabase),
    readDeposits(supabase).catch(() => ({ deposits: [] as Deposit[] })),
    getWalletTotals(supabase),
    getSettings(supabase),
    getTransactionsBetween(supabase, back < `${today.slice(0, 7)}-01` ? back : `${today.slice(0, 7)}-01`, addDays(today, 1)),
    supabase.from("transactions").select("occurred_on").order("occurred_on").limit(1).maybeSingle(),
  ]);
  const sources = { recurring: recurring.items, installments: installments.items, debts, deposits: saved.deposits };
  const items = upcoming(sources, today);

  // What there is now: the wallets' real balances once any is set (as Home shows), else what this
  // month has left so far, its income less its spending.
  const tracked = Object.keys(wallets.totals).length > 0;
  const month = recent.filter((r) => r.occurred_on.slice(0, 7) === today.slice(0, 7));
  const start = tracked
    ? Object.values(wallets.totals).reduce((a: number, n) => a + (n ?? 0), 0)
    : month.reduce((a, r) => a + (r.kind === "income" ? r.amount : -r.amount), 0);
  const spent = recent.filter((r) => r.kind === "expense").map((r) => ({ date: r.occurred_on, amount: r.amount }));
  const { items: dated, expected } = forecastItems(
    {
      upcoming: upcoming(sources, today, Math.round((Date.parse(end) - Date.parse(today)) / 86_400_000)),
      recurring: recurring.items,
      salary: settings.salaryAmount && settings.salaryDay ? { amount: settings.salaryAmount, day: settings.salaryDay, lastMonth: settings.salaryLastMonth } : null,
    },
    today,
    end,
  );
  const ahead = forecast(
    {
      start,
      today,
      daily: usualDay(spent, today, (first.data?.occurred_on as string | undefined) ?? null),
      spentToday: spent.filter((s) => s.date === today).reduce((a, s) => a + s.amount, 0),
      items: dated,
      expected,
    },
    end,
  );
  return { items, today, lang, forecast: { ...ahead, tracked } };
}

export async function categoriesData(supabase: Db): Promise<Props<typeof CategoriesClient>> {
  const [catalog, budgets] = await Promise.all([getCatalog(), getBudgets(supabase)]);
  const ids = catalog.custom.map((c) => c.id);

  // How many transactions each of the user's categories holds, so deleting one says what moves.
  const usage: Record<string, Usage> = {};
  if (ids.length) {
    const { data } = await supabase.from("transactions").select("category_id, amount").in("category_id", ids);
    for (const r of data ?? []) {
      const u = (usage[r.category_id as string] ??= { count: 0, total: 0 });
      u.count += 1;
      u.total += Number(r.amount);
    }
  }
  return { usage, budgets };
}

export async function chatData(supabase: Db): Promise<Props<typeof ChatClient>> {
  // Only the name is needed: read from the login itself (checked here), not fetched from the
  // auth server before anything else could load.
  const { data: auth } = await supabase.auth.getClaims();
  // A history failure (e.g. table not created yet) shouldn't take the whole chat down.
  const context: ChatContext = { income: 0, expense: 0, todayExpense: 0, toReceive: 0, toPay: 0 };
  const [h, rows, debts] = await Promise.allSettled([getChatHistory(supabase), getTransactions(supabase, currentMonth()), getOpenDebts(supabase)]);
  if (h.status === "rejected") console.error("chat history load failed", h.reason);
  if (rows.status === "fulfilled") {
    const today = todayDhaka();
    for (const r of rows.value) {
      context[r.kind] += r.amount;
      if (r.kind === "expense" && r.occurred_on === today) context.todayExpense += r.amount;
    }
  }
  if (debts.status === "fulfilled") {
    for (const d of debts.value) context[d.direction === "lent" ? "toReceive" : "toPay"] += d.amount;
  }
  return { name: userName(auth?.claims ?? null), history: h.status === "fulfilled" ? h.value : [], context };
}

export async function voiceData(supabase: Db, lang: Lang): Promise<Props<typeof VoiceClient>> {
  const today = todayDhaka();
  let rows: TxRow[] = [];
  try {
    rows = (await getTransactions(supabase, currentMonth())).filter((r) => r.occurred_on === today).reverse();
  } catch (error) {
    console.error("today's entries load failed", error);
  }
  return { dateLine: weekdayLine(today, lang), todayRows: rows };
}

/** How many past splits the split screen lists. */
const PAST_SPLITS = 30;

/**
 * Bill split (/split): names to offer, the groups kept, where the user takes payments, and the
 * last splits with which of their dues are paid back (read from the dues themselves; a due gone
 * is `null`). Each part is left empty while its migration hasn't run.
 */
export async function splitData(supabase: Db): Promise<Omit<Props<typeof SplitClient>, "prefill">> {
  const [names, groups, settings, past] = await Promise.all([
    supabase.from("debts").select("person").order("created_at", { ascending: false }).limit(200),
    supabase.from("split_groups").select("id, name, people").order("created_at"),
    supabase.from("user_settings").select("pay_note").maybeSingle(),
    supabase.from("splits").select("*").order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(PAST_SPLITS),
  ]);
  // Stand-ins ("বন্ধু ১") from earlier bills are not anyone in particular: not offered.
  const known = [...new Set((names.data ?? []).map((d) => String(d.person)))].filter((p) => !isStandIn(p)).slice(0, 10);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (past.data ?? []) as any[];
  const ids = rows.flatMap((r) => (Array.isArray(r.dues) ? r.dues : []).map((d: { id?: string }) => d.id).filter(Boolean)) as string[];
  const state = new Map<string, boolean>();
  if (ids.length) {
    const { data } = await supabase.from("debts").select("id, settled").in("id", ids);
    for (const d of data ?? []) state.set(d.id as string, !!d.settled);
  }
  const splits: PastSplit[] = rows.map((r) => ({
    id: r.id,
    title: r.title ?? "",
    note: r.note ?? "",
    total: Number(r.total),
    date: r.occurred_on,
    people: (Array.isArray(r.people) ? r.people : []).map((p: { name?: string; me?: boolean; share?: number; paid?: number }) => ({ name: String(p.name ?? ""), me: !!p.me, share: Number(p.share) || 0, paid: Number(p.paid) || 0 })),
    dues: (Array.isArray(r.dues) ? r.dues : []).map((d: { id?: string; name?: string; direction?: string; amount?: number }) => ({
      id: d.id ?? null,
      name: String(d.name ?? ""),
      direction: d.direction === "borrowed" ? ("borrowed" as const) : ("lent" as const),
      amount: Number(d.amount) || 0,
      settled: d.id && state.has(d.id) ? state.get(d.id)! : null,
    })),
    transfers: (Array.isArray(r.transfers) ? r.transfers : []).map((x: { from?: string; to?: string; amount?: number }) => ({ from: String(x.from ?? ""), to: String(x.to ?? ""), amount: Number(x.amount) || 0 })),
    items: (Array.isArray(r.items) ? r.items : []).map((it: { name?: string; price?: number; who?: unknown[] }) => ({
      name: String(it.name ?? ""),
      price: Number(it.price) || 0,
      who: (Array.isArray(it.who) ? it.who : []).map(String),
    })),
  }));
  return {
    today: todayDhaka(),
    known,
    groups: (groups.data ?? []).map((g) => ({ id: g.id as string, name: g.name as string, people: (Array.isArray(g.people) ? g.people : []).map(String) })),
    payNote: (settings.data?.pay_note as string | null | undefined) ?? "",
    splits,
    ready: !past.error && !groups.error,
  };
}

/**
 * What the split screen starts with when it is opened for an expense written already (Home's
 * "ভাগ করুন", `?tx=`), or with a bill told to the chat (`?total=&n=&names=&title=`).
 */
export async function splitPrefill(supabase: Db, q: Record<string, string | string[] | undefined>): Promise<SplitPrefill | null> {
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : "");
  const tx = one("tx");
  if (/^[0-9a-f-]{36}$/i.test(tx)) {
    const { data } = await supabase.from("transactions").select("id, kind, amount, note, occurred_on, wallet, subcategory, categories(name)").eq("id", tx).maybeSingle();
    if (data && data.kind === "expense") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cat = (data as any).categories;
      return {
        tx: data.id as string,
        total: Number(data.amount),
        title: String(data.note ?? "").replace(/#\S+/g, "").trim().slice(0, 60),
        date: data.occurred_on as string,
        category: (Array.isArray(cat) ? cat[0]?.name : cat?.name) ?? null,
        sub: (data.subcategory as string | null) ?? null,
        wallet: (data.wallet as string | null) ?? null,
        count: 0,
        names: [],
      };
    }
  }
  const total = Number(one("total"));
  const names = one("names").split(",").map((n) => n.trim().slice(0, 60)).filter(Boolean).slice(0, 30);
  const count = Math.min(30, Math.max(0, Math.trunc(Number(one("n")) || 0)));
  if (!(total > 0) && !names.length && !count) return null;
  return { tx: null, total: total > 0 && total < 1e9 ? total : 0, title: one("title").slice(0, 60), date: null, category: null, sub: null, wallet: null, count, names };
}

/** Starting figures from the app: what tracked wallets hold, money owed to the user, and owed by them. */
export async function zakatData(supabase: Db): Promise<Props<typeof ZakatClient>> {
  const [wallets, debts, owned] = await Promise.all([
    getWalletTotals(supabase),
    getOpenDebts(supabase),
    readAssets(supabase).catch(() => ({ list: [] as Asset[], missing: true, rates: {} as MetalRates, ratesOn: null })),
  ]);
  const tracked = Object.values(wallets.totals);
  const cash = tracked.length ? Math.max(0, tracked.reduce((a, n) => a + (n ?? 0), 0)) : null;
  let owedToMe = 0;
  let iOwe = 0;
  for (const d of debts) {
    if (d.direction === "lent") owedToMe += d.amount;
    else iOwe += d.amount;
  }
  // Gold and silver weighed on the worth screen, at the rates set there (lib/gold).
  return { cash, owedToMe, iOwe, metals: zakatMetals(owned.list, owned.rates), ratesOn: owned.ratesOn };
}

/**
 * The price book (/prices): every thing bought with a quantity, with its entry's amount and day,
 * the last two years. `ready` is false while the table's migration hasn't run (nothing to show).
 */
export async function pricesData(supabase: Db): Promise<Props<typeof PricesClient>> {
  const since = shiftMonth(currentMonth(), -24) + "-01";
  const { data, error } = await supabase
    .from("price_notes")
    .select("item, qty, unit, transactions!inner(amount, occurred_on, note)")
    .gte("transactions.occurred_on", since)
    .limit(3000);
  if (error) return { purchases: [], ready: !/price_notes/.test(error.message) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const purchases: Purchase[] = (data ?? []).flatMap((r: any) => {
    const tx = Array.isArray(r.transactions) ? r.transactions[0] : r.transactions;
    return tx ? [{ item: r.item, qty: Number(r.qty), unit: r.unit, amount: Number(tx.amount), date: tx.occurred_on, note: tx.note ?? null }] : [];
  });
  return { purchases, ready: true };
}

/**
 * Days without spending and the challenges (/challenges): what was spent each day in each category
 * over the last year (and back to the oldest challenge's start), the day of the first entry ever,
 * and the challenges. `missing` while the table's migration hasn't run.
 */
export async function challengesData(supabase: Db): Promise<Props<typeof ChallengesClient>> {
  const today = todayDhaka();
  const [listed, first] = await Promise.all([
    supabase.from("challenges").select("id, kind, name, start_on, end_on, target, category, step, ticks").order("created_at"),
    supabase.from("transactions").select("occurred_on").order("occurred_on").limit(1).maybeSingle(),
  ]);
  if (listed.error && !missingTable(listed.error)) throw new Error(listed.error.message);
  const challenges: Challenge[] = (listed.data ?? [])
    .filter((c) => isChallengeKind(c.kind))
    .map((c) => ({
      id: c.id as string,
      kind: c.kind as Challenge["kind"],
      name: c.name as string,
      start: c.start_on as string,
      end: c.end_on as string,
      target: Number(c.target),
      category: (c.category as string | null) ?? null,
      step: c.step === null ? null : Number(c.step),
      ticks: ((c.ticks as number[] | null) ?? []).map(Number),
    }));
  // A year back, or to the start of an older challenge (two years at most).
  const oldest = challenges.reduce((m, c) => (c.start < m ? c.start : m), addDays(today, -365));
  const from = oldest < addDays(today, -730) ? addDays(today, -730) : oldest;
  const rows = await getTransactionsBetween(supabase, from, addDays(today, 1));
  const sums = new Map<string, DaySpend>();
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    const category = catOf(r);
    const key = `${r.occurred_on}|${category}`;
    const s = sums.get(key) ?? { date: r.occurred_on, category, amount: 0 };
    s.amount = Math.round((s.amount + r.amount) * 100) / 100;
    sums.set(key, s);
  }
  return { challenges, spend: [...sums.values()], since: (first.data?.occurred_on as string | undefined) ?? null, today, missing: !!listed.error };
}

/**
 * The shopping list (/shopping): its things, oldest first, and what a unit of each thing bought
 * before last cost, for the estimates. `missing` while the table's migration hasn't run.
 */
/**
 * What will be needed again soon (lib/restock): the year's expenses, each with its price-book
 * line where there is one, and the repeating entries, whose spending is left out. A failure only
 * leaves the card out.
 */
export async function restockData(supabase: Db, today = todayDhaka()): Promise<Restock[]> {
  const from = addDays(today, -RESTOCK_DAYS);
  const cols = "occurred_on, amount, note, categories(name)";
  const read = (withBook: boolean) =>
    supabase.from("transactions").select(withBook ? `${cols}, price_notes(item, qty, unit)` : cols).eq("kind", "expense").gte("occurred_on", from).lte("occurred_on", today).limit(10_000);
  let got = await read(true);
  if (got.error) got = await read(false);
  if (got.error) return [];
  const { data: recurring } = await supabase.from("recurring").select("kind, category, amount, active");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: RestockRow[] = ((got.data ?? []) as any[]).map((r) => {
    const book = Array.isArray(r.price_notes) ? r.price_notes[0] : r.price_notes;
    const cat = Array.isArray(r.categories) ? r.categories[0] : r.categories;
    return { date: r.occurred_on, amount: Number(r.amount), category: cat?.name ?? "", note: r.note ?? null, item: book?.item ?? null, qty: book ? Number(book.qty) : null, unit: book?.unit ?? null };
  });
  const live = (recurring ?? []).filter((x) => x.active !== false).map((x) => ({ kind: String(x.kind), category: String(x.category), amount: Number(x.amount) }));
  return findRestock(rows, today, live);
}

export async function shoppingData(supabase: Db): Promise<Props<typeof ShoppingClient>> {
  const [listed, book, restock] = await Promise.all([
    supabase.from("shopping_items").select("id, name, qty, unit, done, amount, tx").order("created_at").limit(500),
    pricesData(supabase),
    restockData(supabase),
  ]);
  if (listed.error && !missingTable(listed.error)) throw new Error(listed.error.message);
  const items: ShoppingItem[] = (listed.data ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    qty: r.qty === null ? null : Number(r.qty),
    unit: isUnit(r.unit) ? r.unit : null,
    done: !!r.done,
    amount: r.amount === null ? null : Number(r.amount),
    tx: (r.tx as string | null) ?? null,
  }));
  return { items, prices: unitPrices(book.purchases), restock, today: todayDhaka(), missing: !!listed.error };
}

/**
 * The income tax estimate (/tax): for this income year (July to June) and the one before, the
 * income written down in each income category, and what the savings schemes put towards the
 * rebate. The rest (who pays, income not written here, tax already paid) is kept on the phone.
 */
export async function taxData(supabase: Db): Promise<Props<typeof TaxClient>> {
  const today = todayDhaka();
  const now = incomeYearOf(today);
  const before = incomeYearOf(addDays(now.from, -1));
  const [rows, saved] = await Promise.all([
    getTransactionsBetween(supabase, before.from, addDays(today, 1)),
    readDeposits(supabase).catch(() => ({ deposits: [] as Deposit[] })),
  ]);
  const years = [now, before].map((y) => {
    const sums = new Map<string, number>();
    for (const r of rows) {
      if (r.kind !== "income" || r.occurred_on < y.from || r.occurred_on > y.to) continue;
      const c = catOf(r);
      sums.set(c, Math.round(((sums.get(c) ?? 0) + r.amount) * 100) / 100);
    }
    return {
      ...y,
      income: [...sums].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
      invest: schemeInvestment(saved.deposits, y.from, y.to, rulesFor(y.start)),
    };
  });
  return { years, today };
}

/** The remittances received (/remittance), newest first; `missing` while the table's migration hasn't run. */
export async function remittanceData(supabase: Db): Promise<Props<typeof RemittanceClient>> {
  const { data, error } = await supabase
    .from("remittances")
    .select("id, sender, currency, fx_amount, rate, incentive, received_on, wallet, tx")
    .order("received_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error && !missingTable(error)) throw new Error(error.message);
  const list: Remittance[] = (data ?? []).map((r) => ({
    id: r.id as string,
    sender: (r.sender as string) ?? "",
    currency: r.currency as string,
    fx: Number(r.fx_amount),
    rate: Number(r.rate),
    incentive: Number(r.incentive),
    date: r.received_on as string,
    wallet: r.wallet as string,
    tx: (r.tx as string | null) ?? null,
  }));
  return { list, today: todayDhaka(), missing: !!error };
}

/**
 * The shared ledgers (/family): the ones this account is in (RLS shows only those), their members
 * by the names they go by, the owner's live invite codes, and the last year's entries.
 * `missing` while the tables' migration hasn't run.
 */
/** The warranty book (/warranty). `missing` while the table's migration hasn't run. */
export async function warrantyData(supabase: Db): Promise<Omit<Props<typeof WarrantyClient>, "prefill">> {
  const today = todayDhaka();
  const { data, error } = await supabase.from("warranties").select("id, name, bought_on, months, seller, amount, note, tx").order("bought_on", { ascending: false });
  if (error && !missingTable(error)) throw new Error(error.message);
  const warranties: Warranty[] = (data ?? []).map((w) => ({
    id: w.id as string,
    name: w.name as string,
    bought: w.bought_on as string,
    months: Number(w.months),
    seller: (w.seller as string | null) ?? null,
    amount: w.amount === null ? null : Number(w.amount),
    note: (w.note as string | null) ?? null,
    tx: (w.tx as string | null) ?? null,
  }));
  return { warranties, today, missing: !!error };
}

/** The wish list (/wishlist). `missing` while the table's migration hasn't run. */
export async function wishlistData(supabase: Db): Promise<Props<typeof WishlistClient>> {
  const today = todayDhaka();
  const { data, error } = await supabase.from("wishes").select("id, name, amount, note, since, until, state, decided_on").order("until", { ascending: true });
  if (error && !missingTable(error)) throw new Error(error.message);
  const wishes: Wish[] = (data ?? []).map((w) => ({
    id: w.id as string,
    name: w.name as string,
    amount: Number(w.amount),
    note: (w.note as string | null) ?? null,
    since: w.since as string,
    until: w.until as string,
    state: w.state as WishState,
    decided: (w.decided_on as string | null) ?? null,
  }));
  return { wishes, today, missing: !!error };
}

/**
 * Home (`m`, a month other than this one, from ?m=): the month's entries, transfers and dues, the
 * wallets, spending far above usual this week, the month just ended in a new month's first days,
 * the budget and this week's advice. Also handed over after login (/api/warm), so Home opens drawn.
 */
export async function homeData(supabase: Db, lang: Lang, m?: string): Promise<Omit<Props<typeof HomeClient>, "key">> {
  const month = isMonth(m) ? m : currentMonth();
  const thisMonth = month === currentMonth();
  const today = todayDhaka();
  // In a new month's first days, the month just ended is summed up (with the one before it, to compare).
  const last = thisMonth && Number(today.slice(8)) <= SUMMARY_DAYS ? shiftMonth(month, -1) : null;
  const [rows, debts, transfers, wallets, recent, lastRows, beforeRows, settings, insight, trip, claims] = await Promise.all([
    getTransactions(supabase, month),
    getOpenDebts(supabase),
    getTransfersBetween(supabase, ...monthRange(month)),
    // Real balances are "now": shown with the current month only.
    thisMonth ? getWalletTotals(supabase) : NO_WALLET_STATE,
    // Nine weeks of entries, to spot a category spent far more than usual this week.
    thisMonth ? getTransactionsBetween(supabase, addDays(today, -(UNUSUAL_DAYS - 1)), addDays(today, 1)) : [],
    last ? getTransactions(supabase, last) : [],
    last ? getTransactions(supabase, shiftMonth(last, -1)) : [],
    // The month's budget, for what can still be spent today.
    thisMonth ? getSettings(supabase) : null,
    // This week's advice, when it has been made (else Home asks for it: /api/insights).
    thisMonth
      ? supabase
          .from("insights")
          .select("week, lang, lines")
          .eq("week", weekOf(today))
          .maybeSingle()
          .then(({ data }) => data as { week: string; lang: string; lines: string[] } | null)
      : null,
    // The trip that is on, for the phone to mark new expenses with (lib/running-trip).
    thisMonth ? runningTripOf(supabase) : undefined,
    // Whether the account has a name yet (sign-up doesn't ask; Home does): read from the signed token.
    supabase.auth.getClaims().then(({ data }) => data?.claims ?? null),
  ]);
  const unusual = unusualSpending(recent, today);
  const dues = { toReceive: 0, toPay: 0, people: new Set(debts.map((d) => d.person)).size };
  for (const d of debts) dues[d.direction === "lent" ? "toReceive" : "toPay"] += d.amount;
  const reminders = dueReminders(debts, today).map((d) => ({
    id: d.id,
    person: d.person,
    amount: d.amount,
    direction: d.direction,
    state: d.state,
  }));
  return {
    rows,
    transfers,
    totals: wallets.totals,
    lows: wallets.lows,
    dues,
    reminders,
    unusual,
    lastMonth: last ? monthSummary(last, lastRows, beforeRows) : null,
    budget: settings?.monthlyBudget ?? null,
    insight: thisMonth ? (insight && insight.lang === lang ? { week: insight.week, lines: insight.lines } : { week: weekOf(today), lines: null }) : null,
    month: thisMonth ? null : month,
    trip,
    named: !!userName(claims),
  };
}

/** The trip that is on, or null (none, or the trips' table not made yet). */
async function runningTripOf(supabase: Db): Promise<RunningTrip | null> {
  const { data } = await supabase.from("trips").select("id, name, tag, start_on").is("end_on", null).maybeSingle();
  return data ? { id: data.id as string, name: data.name as string, tag: data.tag as string, start: data.start_on as string } : null;
}

/**
 * Travel mode (/trip): every trip, newest first, and the expenses marked with a tag from the
 * oldest trip's first day on, for the screen to pick each trip's own (lib/trip: tripRows).
 * `missing` while the trips' table hasn't been made.
 */
export async function tripData(supabase: Db): Promise<Props<typeof TripClient>> {
  const today = todayDhaka();
  const { data, error } = await supabase.from("trips").select("id, name, tag, start_on, end_on, budget, people, dues_on").order("start_on", { ascending: false }).limit(100);
  if (error) {
    if (missingTable(error)) return { trips: [], rows: [], today, missing: true };
    throw new Error(error.message);
  }
  const trips: Trip[] = (data ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    tag: r.tag as string,
    start: r.start_on as string,
    end: (r.end_on as string | null) ?? null,
    budget: r.budget == null ? null : Number(r.budget),
    people: cleanPeople(Array.isArray(r.people) ? r.people : []),
    duesOn: (r.dues_on as string | null) ?? null,
  }));
  const first = trips.reduce((m, t) => (t.start < m ? t.start : m), today);
  const last = trips.reduce((m, t) => (t.end && t.end > m ? t.end : m), today);
  const rows = trips.length ? await getTransactionsBetween(supabase, first, addDays(last, 1), true) : [];
  return { trips, rows, today, missing: false };
}

/**
 * The electricity bill (/power): the meter readings of the last 400 days, and what was written as
 * electricity (Bills → Electricity) in each of the last 12 months. `missing` while the readings'
 * table hasn't been made.
 */
export async function powerData(supabase: Db): Promise<Props<typeof PowerClient>> {
  const today = todayDhaka();
  const first = shiftMonth(today.slice(0, 7), -11);
  const [listed, bills] = await Promise.all([
    supabase.from("meter_readings").select("id, read_on, reading").gte("read_on", addDays(today, -400)).order("read_on"),
    supabase.from("transactions").select("occurred_on, amount").eq("kind", "expense").eq("subcategory", "electricity").gte("occurred_on", `${first}-01`).lte("occurred_on", today).limit(2000),
  ]);
  if (listed.error && !missingTable(listed.error)) throw new Error(listed.error.message);
  const readings: Reading[] = (listed.data ?? []).map((r) => ({ id: r.id as string, on: r.read_on as string, reading: Number(r.reading) }));
  const sums = new Map<string, number>();
  for (const r of bills.data ?? []) {
    const m = String(r.occurred_on).slice(0, 7);
    sums.set(m, (sums.get(m) ?? 0) + Number(r.amount));
  }
  const spent = Array.from({ length: 12 }, (_, i) => {
    const month = shiftMonth(first, i);
    return { month, amount: Math.round(sums.get(month) ?? 0) };
  });
  return { readings, spent, today, missing: !!listed.error };
}

export async function familyData(supabase: Db): Promise<Props<typeof FamilyClient>> {
  const { data: auth } = await supabase.auth.getClaims();
  const me = (auth?.claims?.sub as string | undefined) ?? "";
  const today = todayDhaka();
  const since = addDays(today, -400);
  const [ledgers, members, invites, entries] = await Promise.all([
    supabase.from("ledgers").select("id, name, owner").order("created_at"),
    supabase.from("ledger_members").select("ledger_id, user_id, name").order("joined_at"),
    supabase.from("ledger_invites").select("code, ledger_id, expires_at").is("used_by", null).gt("expires_at", new Date().toISOString()),
    supabase
      .from("ledger_entries")
      .select("id, ledger_id, user_id, amount, category, note, occurred_on")
      .gte("occurred_on", since)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(3000),
  ]);
  if (ledgers.error) {
    if (missingTable(ledgers.error)) return { me, ledgers: [], members: [], invites: [], entries: [], today, missing: true };
    throw new Error(ledgers.error.message);
  }
  const owners = new Map((ledgers.data ?? []).map((l) => [l.id as string, l.owner as string]));
  return {
    me,
    ledgers: (ledgers.data ?? []).map((l) => ({ id: l.id as string, name: l.name as string, owner: l.owner as string })),
    members: (members.data ?? []).map((m) => ({ ledger: m.ledger_id as string, user: m.user_id as string, name: m.name as string, owner: owners.get(m.ledger_id as string) === m.user_id })),
    invites: (invites.data ?? []).map((i) => ({ ledger: i.ledger_id as string, code: i.code as string, expires: i.expires_at as string })),
    entries: (entries.data ?? []).map(
      (e): LedgerEntry => ({ id: e.id as string, ledger: e.ledger_id as string, user: e.user_id as string, amount: Number(e.amount), category: e.category as string, note: (e.note as string) ?? "", date: e.occurred_on as string }),
    ),
    today,
    missing: false,
  };
}

/** How far back the shops screen looks (/shops): a year, its longest period. */
const SHOP_DAYS = 365;

/**
 * Spending by shop (/shops): the year's entries (with their shop; the screen counts the
 * expenses) and the price book's purchases with the shop each was bought at, for where things
 * cost less. `ready` is false while the shop's column hasn't been made.
 */
export async function shopsData(supabase: Db): Promise<Props<typeof ShopsClient>> {
  const today = todayDhaka();
  const from = addDays(today, -(SHOP_DAYS - 1));
  const [rows, notes] = await Promise.all([
    getTransactionsBetween(supabase, from, addDays(today, 1)),
    supabase.from("price_notes").select("item, qty, unit, transactions!inner(amount, occurred_on, shop)").gte("transactions.occurred_on", from).not("transactions.shop", "is", null).limit(3000),
  ]);
  const ready = !notes.error || !/shop/.test(notes.error.message);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const purchases: ShopPurchase[] = (notes.data ?? []).flatMap((r: any) => {
    const tx = Array.isArray(r.transactions) ? r.transactions[0] : r.transactions;
    return tx ? [{ item: r.item, qty: Number(r.qty), unit: r.unit, amount: Number(tx.amount), date: tx.occurred_on, shop: tx.shop ?? null }] : [];
  });
  // Only the expenses with a shop go to the screen (a year of them all is a lot to keep); those
  // without are summed here for each of its periods.
  const expenses = rows.filter((r) => r.kind === "expense");
  const unnamed = Object.fromEntries(
    SHOP_PERIODS.map((p) => [p, Math.round(expenses.filter((r) => !r.shop && r.occurred_on >= periodStart(p, today)).reduce((sum, r) => sum + r.amount, 0))]),
  ) as Record<ShopPeriod, number>;
  return { rows: expenses.filter((r) => r.shop), unnamed, purchases, today, ready };
}

/** How far back the habits screen looks (/habits): a year, its longest period. */
const HABIT_DAYS = 366;

/**
 * Spending habits (/habits): the last year's expenses, each as its day, amount and category only
 * (the screen works the weekdays and parts of the month out itself, lib/habits).
 */
export async function habitsData(supabase: Db): Promise<Props<typeof HabitsClient>> {
  const today = todayDhaka();
  const rows = await getTransactionsBetween(supabase, addDays(today, -HABIT_DAYS), today);
  const spends = rows.filter((r) => r.kind === "expense").map((r) => ({ date: r.occurred_on, amount: r.amount, category: catOf(r) }));
  return { spends, today };
}

/**
 * The business book (/business): every line of the last BIZ_MONTHS months, and from before them
 * only what each customer and supplier still owed (worked out here from their older lines), so a
 * busy book doesn't send years of lines. `missing` while the table's migration hasn't run.
 */
export async function businessData(supabase: Db): Promise<Props<typeof BusinessClient>> {
  const today = todayDhaka();
  const from = `${shiftMonth(today.slice(0, 7), -(BIZ_MONTHS - 1))}-01`;
  const cols = "id, kind, amount, party, credit, note, occurred_on";
  const [recent, older] = await Promise.all([
    supabase.from("biz_entries").select(cols).gte("occurred_on", from).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(5000),
    supabase.from("biz_entries").select(cols).lt("occurred_on", from).not("party", "is", null).limit(20000),
  ]);
  if (recent.error) {
    if (missingTable(recent.error)) return { entries: [], carry: [], today, missing: true };
    throw new Error(recent.error.message);
  }
  const shape = (r: Record<string, unknown>): BizEntry[] =>
    isBizKind(r.kind)
      ? [{ id: r.id as string, kind: r.kind, amount: Number(r.amount), party: (r.party as string) ?? null, credit: !!r.credit, note: (r.note as string) ?? null, date: r.occurred_on as string }]
      : [];
  const carry: PartyCarry[] = bizParties((older.data ?? []).flatMap(shape))
    .filter((p) => p.owed !== 0 || p.owes !== 0)
    .map((p) => ({ name: p.name, owed: p.owed, owes: p.owes, last: p.last }));
  return { entries: (recent.data ?? []).flatMap(shape), carry, today, missing: false };
}

/**
 * The year as a story (/review): `y` the year (this one in December, else the last, as
 * reviewYear says), its entries and the year before's spending to the same day.
 */
export async function reviewData(supabase: Db, y?: string): Promise<Omit<Props<typeof ReviewClient>, "key">> {
  const today = todayDhaka();
  const thisYear = Number(today.slice(0, 4));
  const year = /^\d{4}$/.test(y ?? "") && Number(y) >= 2000 && Number(y) <= thisYear ? Number(y) : reviewYear(today);

  // The year before, to the same day for the year still going, so the two are fair to compare.
  // 29 February has no twin: the 28th stands in.
  const sameDay = `${year - 1}-${today.slice(5) === "02-29" ? "02-28" : today.slice(5)}`;
  const beforeUntil = year === thisYear ? sameDay : `${year - 1}-12-31`;

  const [rows, earlier, first] = await Promise.all([
    getTransactionsBetween(supabase, `${year}-01-01`, `${year + 1}-01-01`),
    getTransactionsBetween(supabase, `${year - 1}-01-01`, addDays(beforeUntil, 1)),
    supabase.from("transactions").select("occurred_on").order("occurred_on").limit(1).maybeSingle(),
  ]);
  const spentBefore = earlier.reduce((sum, r) => (r.kind === "expense" ? sum + r.amount : sum), 0);
  return {
    year,
    today,
    rows,
    since: (first.data?.occurred_on as string | undefined) ?? null,
    before: spentBefore > 0 ? Math.round(spentBefore) : null,
  };
}

type CategoryProps = Omit<Props<typeof CategoryDetailClient>, "key">;

/** A category's page from the month's rows (and last month's), as /categories/[slug] shows it. */
function categoryView(name: string, kind: "expense" | "income", month: string, lang: Lang, rows: TxRow[], lastRows: TxRow[], budgets: Record<string, number>): CategoryProps {
  const mine = (r: TxRow) => r.kind === kind && catOf(r) === name;
  const [y, mo] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const today = month === currentMonth() ? Number(todayDhaka().slice(8, 10)) : days;
  return {
    name,
    kind,
    month: month === currentMonth() ? null : month,
    monthLabel: monthLabel(month, lang),
    rows: rows.filter(mine),
    lastMonth: lastRows.filter(mine).reduce((a, r) => a + r.amount, 0),
    budget: budgets[name] ?? null,
    days,
    today,
  };
}

/** One category's page (/categories/[slug]), for the month `m` (this one when not given); null for no such category. */
export async function categoryData(supabase: Db, slug: string, lang: Lang, m?: string): Promise<CategoryProps | null> {
  const catalog = await getCatalog();
  const name = catalog.categoryBySlug(slug);
  if (!name) return null;
  const kind = catalog.kindOf(name);
  const month = isMonth(m) ? m : currentMonth();
  const [rows, lastRows, budgets] = await Promise.all([
    getTransactions(supabase, month),
    getTransactions(supabase, shiftMonth(month, -1)),
    kind === "expense" ? getBudgets(supabase) : Promise.resolve({} as Record<string, number>),
  ]);
  return categoryView(name, kind, month, lang, rows, lastRows, budgets);
}

/** Categories handed over ahead (components/WarmScreens): this month's most spent on. */
const WARM_CATEGORIES = 8;

/**
 * The pages of this month's most spent-on expense categories, keyed as each is remembered
 * (`category:<slug>`), so the first tap on one opens at once. Expense only: an income page sits
 * behind "আয় গোপন", and is not kept ahead of being asked for.
 */
export async function topCategoriesData(supabase: Db, lang: Lang): Promise<Record<string, CategoryProps>> {
  const month = currentMonth();
  const [catalog, rows, lastRows, budgets] = await Promise.all([getCatalog(), getTransactions(supabase, month), getTransactions(supabase, shiftMonth(month, -1)), getBudgets(supabase)]);
  const spent = new Map<string, number>();
  for (const r of rows) if (r.kind === "expense") spent.set(catOf(r), (spent.get(catOf(r)) ?? 0) + r.amount);
  const top = [...spent].sort((a, b) => b[1] - a[1]).slice(0, WARM_CATEGORIES).map(([name]) => name);
  return Object.fromEntries(
    top.filter((name) => catalog.categoryDef(name)).map((name) => [`category:${catalog.slugFor(name)}`, categoryView(name, "expense", month, lang, rows, lastRows, budgets)]),
  );
}

/** Every screen warmScreens can hand over, by the name it is remembered under. */
export const WARM_SCREENS = {
  dues: (db: Db) => duesData(db),
  balance: (db: Db) => balanceData(db),
  budget: (db: Db, lang: Lang) => budgetData(db, lang),
  calendar: (db: Db) => calendarData(db),
  year: (db: Db) => yearData(db),
  dashboard: (db: Db, lang: Lang) => dashboardData(db, lang),
  goals: (db: Db) => goalsData(db),
  emi: (db: Db) => emiData(db),
  recurring: (db: Db) => recurringData(db),
  events: (db: Db) => eventsData(db),
  worth: (db: Db) => worthData(db),
  bills: (db: Db, lang: Lang) => billsData(db, lang),
  categories: (db: Db) => categoriesData(db),
  chat: (db: Db) => chatData(db),
  voice: (db: Db, lang: Lang) => voiceData(db, lang),
  split: (db: Db) => splitData(db),
  zakat: (db: Db) => zakatData(db),
  prices: (db: Db) => pricesData(db),
  deposits: (db: Db) => depositsData(db),
  challenges: (db: Db) => challengesData(db),
  shopping: (db: Db) => shoppingData(db),
  tax: (db: Db) => taxData(db),
  remittance: (db: Db) => remittanceData(db),
  family: (db: Db) => familyData(db),
  warranty: (db: Db) => warrantyData(db),
  wishlist: (db: Db) => wishlistData(db),
  power: (db: Db) => powerData(db),
  trip: (db: Db) => tripData(db),
  shops: (db: Db) => shopsData(db),
  habits: (db: Db) => habitsData(db),
  business: (db: Db) => businessData(db),
  review: (db: Db) => reviewData(db),
  home: (db: Db, lang: Lang) => homeData(db, lang),
} satisfies Record<string, (db: Db, lang: Lang) => Promise<object>>;

export type WarmScreen = keyof typeof WARM_SCREENS;
