import type { SupabaseClient } from "@supabase/supabase-js";
import { budgetStatus } from "./budget";
import { nameIn } from "./categories";
import { catOf } from "./category-stats";
import { currentMonth, money } from "./format";
import { tFor, type Lang } from "./i18n";
import { getBudgets, getSettings, getTransactions } from "./queries";

/**
 * After expenses are saved: a warning for each budget this month that is now 80% used or more,
 * for the categories just spent in and for the month's total. Empty when all is well.
 * Entries in other months are not checked.
 */
export async function budgetWarnings(
  supabase: SupabaseClient,
  saved: { category: string; date: string }[],
  lang: Lang,
): Promise<string[]> {
  const t = tFor(lang);
  const month = currentMonth();
  const cats = [...new Set(saved.filter((s) => s.date.startsWith(month)).map((s) => s.category))];
  if (cats.length === 0) return [];

  const [budgets, settings, rows] = await Promise.all([
    getBudgets(supabase),
    getSettings(supabase).catch(() => null),
    getTransactions(supabase, month),
  ]);
  const spent = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    spent.set(catOf(r), (spent.get(catOf(r)) ?? 0) + r.amount);
    total += r.amount;
  }

  const out: string[] = [];
  for (const c of cats) {
    const budget = budgets[c];
    if (!budget) continue;
    const used = spent.get(c) ?? 0;
    const s = budgetStatus(used, budget, lang);
    const name = nameIn(c, lang);
    if (s.level === "over") {
      out.push(t(`${name} বাজেট ${money(used - budget)} ছাড়িয়ে গেছে`, `${name} is ${money(used - budget)} over budget`));
    } else if (s.level === "warn") {
      out.push(t(`${name} বাজেটের ${Math.round(s.pct)}% শেষ`, `${Math.round(s.pct)}% of the ${name} budget used`));
    }
  }
  const limit = settings?.monthlyBudget;
  if (limit) {
    const s = budgetStatus(total, limit, lang);
    if (s.level === "over") out.push(t(`মাসের মোট বাজেট ${money(total - limit)} ছাড়িয়ে গেছে`, `This month is ${money(total - limit)} over the total budget`));
    else if (s.level === "warn") out.push(t(`মাসের মোট বাজেটের ${Math.round(s.pct)}% শেষ`, `${Math.round(s.pct)}% of this month's budget used`));
  }
  return out;
}
