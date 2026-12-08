import { budgetStatus } from "@/lib/budget";
import { currentMonth } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { tFor } from "@/lib/i18n";
import { nameIn } from "@/lib/categories";
import { getBudgets, getSettings, getTransactions } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { displayName, userName } from "@/lib/user";
import HeaderBar, { type BudgetAlert } from "./HeaderBar";

/** App header with this month's budget alerts behind the bell. */
export default async function AppHeader() {
  const supabase = await createClient();
  const lang = await getLang();
  const t = tFor(lang);
  // The name and email are in the signed token: no round trip to Supabase Auth.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;
  const name = userName(user);
  const shown = displayName(user);

  const alerts: BudgetAlert[] = [];
  try {
    const [rows, budgets, settings] = await Promise.all([
      getTransactions(supabase, currentMonth()),
      getBudgets(supabase),
      getSettings(supabase),
    ]);
    const spent = new Map<string, number>();
    let total = 0;
    for (const r of rows) {
      if (r.kind !== "expense") continue;
      total += r.amount;
      const n = r.category?.name ?? "অন্যান্য";
      spent.set(n, (spent.get(n) ?? 0) + r.amount);
    }
    if (settings.monthlyBudget) {
      const s = budgetStatus(total, settings.monthlyBudget, lang);
      if (s.level !== "ok") alerts.push({ name: t("মাসের মোট বাজেট", "Monthly total budget"), pct: s.pct, spent: total, budget: settings.monthlyBudget });
    }
    for (const [cat, budget] of Object.entries(budgets)) {
      const s = budgetStatus(spent.get(cat) ?? 0, budget, lang);
      if (s.level !== "ok") alerts.push({ name: nameIn(cat, lang), pct: s.pct, spent: spent.get(cat) ?? 0, budget });
    }
    alerts.sort((a, b) => b.pct - a.pct);
  } catch (error) {
    console.error("header alerts failed", error);
  }

  return <HeaderBar name={shown} hasName={!!name} alerts={alerts} />;
}
