import type { SupabaseClient } from "@supabase/supabase-js";
import { nameIn, type Catalog } from "./categories";
import { budgetStatus } from "./budget";
import { currentMonth, monthRange, shiftMonth, taka, todayDhaka, bn } from "./format";
import { tFor, type Lang, type T } from "./i18n";
import type { ChatQuery } from "./parse";
import { getBudgets, getOpenDebts, getSettings, getTransactionsBetween, getWalletTotals, type TxRow } from "./queries";
import { WALLET_IDS, walletLabel, walletMeta } from "./wallets";

/*
 * Answers to questions asked in the AI chat ("আজ কত খরচ হলো?"), worked out here from the
 * user's own records. The AI only says what is being asked; every number comes from the
 * database, so an answer is never a guess.
 */

/** YYYY-MM-DD moved by `days`. */
function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** [from, to): the period's first day and the day after its last. */
function range(period: ChatQuery["period"], today: string): [string, string] {
  const tomorrow = addDays(today, 1);
  switch (period) {
    case "today":
      return [today, tomorrow];
    case "yesterday":
      return [addDays(today, -1), today];
    case "this_week": {
      // The week starts on Saturday in Bangladesh.
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
      return [addDays(today, -((dow + 1) % 7)), tomorrow];
    }
    case "last_month":
      return monthRange(shiftMonth(currentMonth(), -1));
    case "this_year":
      return [`${today.slice(0, 4)}-01-01`, tomorrow];
    default:
      return monthRange(currentMonth());
  }
}

function periodName(period: ChatQuery["period"], t: T) {
  return {
    today: t("আজ", "Today"),
    yesterday: t("গতকাল", "Yesterday"),
    this_week: t("এই সপ্তাহে", "This week"),
    this_month: t("এই মাসে", "This month"),
    last_month: t("গত মাসে", "Last month"),
    this_year: t("এই বছরে", "This year"),
  }[period];
}

/** Spent or received in the period, with the biggest categories when none was named. */
async function moneyFlow(supabase: SupabaseClient, q: ChatQuery, lang: Lang, t: T) {
  const kind = q.what === "earned" ? "income" : "expense";
  const rows = (await getTransactionsBetween(supabase, ...range(q.period, todayDhaka()))).filter(
    (r: TxRow) =>
      r.kind === kind && (!q.category || r.category?.name === q.category) && (!q.wallet || r.wallet === q.wallet),
  );
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const when = periodName(q.period, t);
  const cat = q.category ? nameIn(q.category, lang) : "";
  const wallet = q.wallet ? walletLabel(walletMeta(q.wallet), lang) : "";
  const verb = kind === "expense" ? t("খরচ", "spent") : t("আয়", "received");

  if (rows.length === 0) {
    return t(
      `${when}${cat ? ` ${cat}-এ` : ""}${wallet ? ` ${wallet} থেকে` : ""} কোনো ${verb} লেখা নেই।`,
      `Nothing ${verb}${cat ? ` on ${cat}` : ""}${wallet ? ` from ${wallet}` : ""} ${when.toLowerCase()}.`,
    );
  }

  const count = t(`${bn(rows.length, lang)}টি হিসাব`, `${rows.length} ${rows.length === 1 ? "entry" : "entries"}`);
  let line = t(
    `${when}${cat ? ` ${cat}-এ` : ""}${wallet ? ` ${wallet} থেকে` : ""} মোট ${verb} ${taka(total, lang)} (${count})।`,
    `${when}${cat ? ` on ${cat}` : ""}${wallet ? ` from ${wallet}` : ""} you ${verb} ${taka(total, lang)} in all (${count}).`,
  );

  if (!q.category) {
    const byCat = new Map<string, number>();
    for (const r of rows) {
      const n = r.category?.name ?? (kind === "expense" ? "অন্যান্য" : "অন্যান্য আয়");
      byCat.set(n, (byCat.get(n) ?? 0) + r.amount);
    }
    const top = [...byCat].sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (top.length > 1) {
      line += `\n${t("সবচেয়ে বেশি", "Most")}: ${top.map(([n, v]) => `${nameIn(n, lang)} ${taka(v, lang)}`).join(" · ")}`;
    }
  }
  return line;
}

/** What the tracked wallets hold now. */
async function balance(supabase: SupabaseClient, q: ChatQuery, lang: Lang, t: T) {
  const { totals } = await getWalletTotals(supabase);
  const name = (w: string) => walletLabel(walletMeta(w), lang);
  if (q.wallet) {
    const v = totals[q.wallet];
    return v === undefined
      ? t(
          `${name(q.wallet)}-এর ব্যালেন্স রাখা হয়নি। ব্যালেন্স পেজে একবার বসিয়ে দিলে এরপর থেকে বলতে পারব।`,
          `${name(q.wallet)} isn't tracked yet. Set its balance once on the Balance page and I can tell you from then on.`,
        )
      : t(`${name(q.wallet)}-এ এখন ${taka(v, lang)} আছে।`, `${name(q.wallet)} holds ${taka(v, lang)} now.`);
  }
  const tracked = WALLET_IDS.filter((w) => totals[w] !== undefined);
  if (tracked.length === 0) {
    return t(
      "কোনো ওয়ালেটের ব্যালেন্স রাখা হয়নি। ব্যালেন্স পেজে বসিয়ে দিলে এরপর থেকে বলতে পারব।",
      "No wallet is tracked yet. Set their balances on the Balance page and I can tell you from then on.",
    );
  }
  const sum = tracked.reduce((s, w) => s + totals[w]!, 0);
  return `${t("এখন আছে", "You have")}: ${tracked.map((w) => `${name(w)} ${taka(totals[w]!, lang)}`).join(" · ")}\n${t("মোট", "In all")} ${taka(sum, lang)}`;
}

/** Money lent and borrowed, still open: in all, or for one person. */
async function dues(supabase: SupabaseClient, q: ChatQuery, lang: Lang, t: T) {
  let open = await getOpenDebts(supabase);
  if (q.person) open = open.filter((d) => d.person.includes(q.person) || q.person.includes(d.person));
  const get = open.filter((d) => d.direction === "lent");
  const give = open.filter((d) => d.direction === "borrowed");
  const sum = (xs: typeof open) => xs.reduce((s, d) => s + d.amount, 0);
  if (open.length === 0) {
    return q.person
      ? t(`${q.person}-এর সাথে কোনো বাকি/পাওনা খোলা নেই।`, `Nothing open with ${q.person}.`)
      : t("কোনো বাকি/পাওনা খোলা নেই।", "No dues are open.");
  }
  const people = (xs: typeof open) => {
    const by = new Map<string, number>();
    for (const d of xs) by.set(d.person, (by.get(d.person) ?? 0) + d.amount);
    return [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, v]) => `${p} ${taka(v, lang)}`).join(" · ");
  };
  const lines: string[] = [];
  if (get.length) lines.push(`${t("পাবেন", "To get")} ${taka(sum(get), lang)}: ${people(get)}`);
  if (give.length) lines.push(`${t("দেবেন", "To pay")} ${taka(sum(give), lang)}: ${people(give)}`);
  // One person, with dues both ways: where the two leave them (the dues screen can set them off).
  if (q.person && get.length && give.length) {
    const net = Math.round((sum(get) - sum(give)) * 100) / 100;
    lines.push(
      net === 0
        ? t("সব মিলিয়ে: শোধবোধ", "In all: even")
        : net > 0
          ? t(`সব মিলিয়ে পাবেন ${taka(net, lang)}`, `In all they owe you ${taka(net, lang)}`)
          : t(`সব মিলিয়ে দেবেন ${taka(-net, lang)}`, `In all you owe ${taka(-net, lang)}`),
    );
  }
  return lines.join("\n");
}

/** This month's budget left: in all, or for one category. */
async function budget(supabase: SupabaseClient, q: ChatQuery, lang: Lang, t: T) {
  const [budgets, settings, rows] = await Promise.all([
    getBudgets(supabase),
    getSettings(supabase),
    getTransactionsBetween(supabase, ...monthRange(currentMonth())),
  ]);
  const spentOn = (cat?: string) =>
    rows.filter((r) => r.kind === "expense" && (!cat || r.category?.name === cat)).reduce((s, r) => s + r.amount, 0);
  const limit = q.category ? budgets[q.category] : settings.monthlyBudget;
  const label = q.category ? nameIn(q.category, lang) : t("মাসের মোট", "The monthly total");
  if (!limit) {
    return t(
      `${q.category ? `${label}-এর` : "মাসের মোট"} বাজেট দেওয়া নেই। বাজেট পেজে বসিয়ে নিতে পারেন।`,
      `${q.category ? `${label} has` : "There's"} no budget set${q.category ? "" : " for the month"}. You can set one on the Budget page.`,
    );
  }
  const spent = spentOn(q.category || undefined);
  const s = budgetStatus(spent, limit);
  const left = limit - spent;
  return left >= 0
    ? t(
        `${label} বাজেট ${taka(limit, lang)}: খরচ ${taka(spent, lang)}, বাকি ${taka(left, lang)} (${bn(Math.round(s.pct), lang)}% শেষ)।`,
        `${label} budget ${taka(limit, lang)}: spent ${taka(spent, lang)}, ${taka(left, lang)} left (${Math.round(s.pct)}% used).`,
      )
    : t(
        `${label} বাজেট ${taka(limit, lang)} ছাড়িয়ে ${taka(-left, lang)} বেশি খরচ হয়েছে।`,
        `${label} is ${taka(-left, lang)} over its ${taka(limit, lang)} budget.`,
      );
}

/** The answer to a question asked in the chat, in the user's language; null if it can't be worked out. */
export async function answerQuery(supabase: SupabaseClient, q: ChatQuery, lang: Lang, catalog: Catalog): Promise<string | null> {
  const t = tFor(lang);
  // A category the AI named must be one of this user's; otherwise the answer covers all.
  const query = q.category && !catalog.categoryDef(q.category) ? { ...q, category: "" } : q;
  try {
    switch (query.what) {
      case "spent":
      case "earned":
        return await moneyFlow(supabase, query, lang, t);
      case "balance":
        return await balance(supabase, query, lang, t);
      case "dues":
        return await dues(supabase, query, lang, t);
      case "budget":
        return await budget(supabase, query, lang, t);
    }
  } catch (error) {
    console.error("chat answer failed", error instanceof Error ? error.message : error);
    return null;
  }
}
