/**
 * The week's advice (Home, and a notification on Friday night): a few plain lines about where the
 * money went lately and what to watch. The figures are worked out here, the same way whatever the
 * day of the month; the AI only puts them into words (lib/insight-make.ts), and when it can't,
 * `plainLines` says the same from the figures alone. Spending only: income stays private, as a
 * notification is read on the lock screen.
 */

import { nameIn } from "./categories";
import type { Lang, T } from "./i18n";

/** One expense, as the advice needs it. */
export interface SpendRow {
  amount: number;
  date: string;
  category: string;
}

export interface CategoryChange {
  category: string;
  /** The last 30 days. */
  now: number;
  /** The 30 days before them. */
  before: number;
  /** Percent, against `before`; null when there was nothing before. */
  change: number | null;
}

export interface InsightFacts {
  /** The last 30 days and the 30 before them, in all. */
  thirty: { now: number; before: number };
  /** The last 7 days, and an ordinary week before them (the 4 weeks before, on average). */
  week: { now: number; usual: number };
  /** The categories that moved most, and the biggest ones. */
  categories: CategoryChange[];
  /** This month's budget, when there is one: what is left and how many days it has to last. */
  budget: { monthly: number; spent: number; left: number; daysLeft: number; perDay: number } | null;
  /** Expenses in the last 30 days: too few, and there is nothing worth saying. */
  count: number;
}

const DAY = 86_400_000;
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const round = (n: number) => Math.round(n);

/** The Saturday a week starts on (as weeks go in Bangladesh): the advice is made once a week. */
export function weekOf(date: string): string {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 Sunday … 6 Saturday
  return addDays(date, -((day + 1) % 7));
}

/** Fewer expenses than this in 30 days: nothing worth advising on yet. */
export const MIN_ENTRIES = 5;

/** The figures the advice is made from. `rows` are the expenses of the last 60 days at least. */
export function insightFacts(rows: SpendRow[], today: string, monthlyBudget: number | null): InsightFacts {
  const from30 = addDays(today, -29);
  const from60 = addDays(today, -59);
  const from7 = addDays(today, -6);
  const from35 = addDays(today, -34);
  const month = today.slice(0, 7);
  const now = new Map<string, number>();
  const before = new Map<string, number>();
  let thirty = 0;
  let prior = 0;
  let week = 0;
  let fourWeeks = 0;
  let monthSpent = 0;
  let count = 0;
  for (const r of rows) {
    if (!(r.amount > 0) || r.date > today) continue;
    if (r.date.startsWith(month)) monthSpent += r.amount;
    if (r.date >= from30) {
      thirty += r.amount;
      count++;
      now.set(r.category, (now.get(r.category) ?? 0) + r.amount);
    } else if (r.date >= from60) {
      prior += r.amount;
      before.set(r.category, (before.get(r.category) ?? 0) + r.amount);
    }
    if (r.date >= from7) week += r.amount;
    else if (r.date >= from35) fourWeeks += r.amount;
  }

  const all = [...new Set([...now.keys(), ...before.keys()])].map((category) => {
    const n = now.get(category) ?? 0;
    const b = before.get(category) ?? 0;
    return { category, now: round(n), before: round(b), change: b > 0 ? round(((n - b) / b) * 100) : null };
  });
  // The ones that moved by a sum worth noticing, most first; then the biggest, so a steady big one is there too.
  const moved = all.filter((c) => Math.abs(c.now - c.before) >= 300 && (c.change === null ? c.now >= 500 : Math.abs(c.change) >= 20)).sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before));
  const biggest = [...all].sort((a, b) => b.now - a.now);
  const categories = [...new Map([...moved.slice(0, 4), ...biggest.slice(0, 3)].map((c) => [c.category, c])).values()].slice(0, 6);

  const monthEnd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const daysLeft = Math.round((Date.parse(`${monthEnd}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY) + 1;
  const budget =
    monthlyBudget && monthlyBudget > 0
      ? { monthly: round(monthlyBudget), spent: round(monthSpent), left: round(monthlyBudget - monthSpent), daysLeft, perDay: round(Math.max(0, monthlyBudget - monthSpent) / daysLeft) }
      : null;

  return { thirty: { now: round(thirty), before: round(prior) }, week: { now: round(week), usual: round(fourWeeks / 4) }, categories, budget, count };
}

/** Taka as the advice writes it: "৳ ৪,২০০" in Bangla, "৳ 4,200" in English. */
function tk(n: number, lang: Lang) {
  return `৳ ${Math.round(n).toLocaleString(lang === "en" ? "en-IN" : "bn-BD")}`;
}
const pct = (n: number, lang: Lang) => Math.abs(n).toLocaleString(lang === "en" ? "en-IN" : "bn-BD");

/** The advice from the figures alone, for when the AI can't be asked: two or three lines. */
export function plainLines(f: InsightFacts, t: T, lang: Lang): string[] {
  const lines: string[] = [];
  const up = f.categories.filter((c) => c.change !== null && c.change > 0 && c.now - c.before >= 300).sort((a, b) => b.now - b.before - (a.now - a.before))[0];
  const down = f.categories.filter((c) => c.change !== null && c.change < 0 && c.before - c.now >= 300).sort((a, b) => a.now - a.before - (b.now - b.before))[0];
  if (up) {
    const name = nameIn(up.category, lang);
    lines.push(t(`${name}-এ গত ৩০ দিনে ${tk(up.now, lang)}, আগের ৩০ দিনের চেয়ে ${pct(up.change!, lang)}% বেশি।`, `${name}: ${tk(up.now, lang)} in the last 30 days, ${pct(up.change!, lang)}% more than the 30 before.`));
  }
  if (down) {
    const name = nameIn(down.category, lang);
    lines.push(t(`${name}-এ খরচ ${pct(down.change!, lang)}% কমেছে (${tk(down.before, lang)} থেকে ${tk(down.now, lang)}), ভালো চলছে।`, `${name} is down ${pct(down.change!, lang)}% (${tk(down.before, lang)} to ${tk(down.now, lang)}): well done.`));
  }
  if (f.week.usual > 0 && f.week.now > f.week.usual * 1.25) {
    lines.push(t(`এই সপ্তাহে ${tk(f.week.now, lang)} খরচ, সাধারণ সপ্তাহে ${tk(f.week.usual, lang)}।`, `${tk(f.week.now, lang)} spent this week; an ordinary week is ${tk(f.week.usual, lang)}.`));
  }
  if (f.budget) {
    lines.push(
      f.budget.left > 0
        ? t(`মাসের বাজেটে ${tk(f.budget.left, lang)} বাকি, বাকি ${pct(f.budget.daysLeft, lang)} দিনে দিনে ${tk(f.budget.perDay, lang)} করে খরচ করা যায়।`, `${tk(f.budget.left, lang)} of the month's budget is left: ${tk(f.budget.perDay, lang)} a day for the ${f.budget.daysLeft} days to go.`)
        : t(`এ মাসের বাজেট ${tk(-f.budget.left, lang)} ছাড়িয়ে গেছে।`, `This month's budget is ${tk(-f.budget.left, lang)} over.`),
    );
  }
  if (lines.length === 0 && f.thirty.before > 0) {
    const change = Math.round(((f.thirty.now - f.thirty.before) / f.thirty.before) * 100);
    lines.push(
      change === 0
        ? t(`গত ৩০ দিনে ${tk(f.thirty.now, lang)} খরচ, আগের ৩০ দিনের মতোই।`, `${tk(f.thirty.now, lang)} spent in the last 30 days, the same as the 30 before.`)
        : t(`গত ৩০ দিনে ${tk(f.thirty.now, lang)} খরচ, আগের ৩০ দিনের চেয়ে ${pct(change, lang)}% ${change > 0 ? "বেশি" : "কম"}।`, `${tk(f.thirty.now, lang)} spent in the last 30 days, ${pct(change, lang)}% ${change > 0 ? "more" : "less"} than the 30 before.`),
    );
  }
  return lines.slice(0, 3);
}

/** The figures as the AI is given them: category names in the reader's language, no ids. */
export function factsForAi(f: InsightFacts, lang: Lang) {
  return {
    last30Days: f.thirty.now,
    previous30Days: f.thirty.before,
    last7Days: f.week.now,
    ordinaryWeek: f.week.usual,
    categories: f.categories.map((c) => ({ name: nameIn(c.category, lang), last30Days: c.now, previous30Days: c.before, changePercent: c.change })),
    monthlyBudget: f.budget,
  };
}

/** The AI's answer as lines: bullets only, short, at most three; none when it gave nothing usable. */
export function aiLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim().replace(/^[-•*]\s*/, "").replace(/\*\*/g, "").trim())
    .filter((l) => l.length >= 8 && l.length <= 220)
    .slice(0, 3);
}
