import type { SupabaseClient } from "@supabase/supabase-js";
import { catOf } from "./category-stats";
import { missingTable, type TxRow } from "./queries";
import { tagsIn } from "./tags";

/** A budget for an occasion: Eid, a wedding, a trip. */
export interface EventBudget {
  id: string;
  name: string;
  budget: number;
  startOn: string;
  endOn: string;
  /** Expense categories counted; empty means all. */
  categories: string[];
  /** Only entries with this tag (no #), when set. */
  tag: string | null;
}

export async function getEventBudgets(supabase: SupabaseClient): Promise<{ items: EventBudget[]; missing: boolean }> {
  const { data, error } = await supabase.from("event_budgets").select("id, name, budget, start_on, end_on, categories, tag").order("start_on", { ascending: false });
  if (error) {
    if (missingTable(error)) return { items: [], missing: true };
    throw new Error(error.message);
  }
  const items = (data ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    budget: Number(r.budget),
    startOn: r.start_on as string,
    endOn: r.end_on as string,
    categories: (r.categories as string[] | null) ?? [],
    tag: (r.tag as string | null) ?? null,
  }));
  return { items, missing: false };
}

/** The expenses that count against this budget. */
export function eventRows(e: EventBudget, rows: TxRow[]): TxRow[] {
  return rows.filter(
    (r) =>
      r.kind === "expense" &&
      r.occurred_on >= e.startOn &&
      r.occurred_on <= e.endOn &&
      (e.categories.length === 0 || e.categories.includes(catOf(r))) &&
      (!e.tag || tagsIn(r.note).includes(e.tag)),
  );
}

/** Spent per category, most first. */
export function byCategory(rows: TxRow[]): { name: string; amount: number }[] {
  const by = new Map<string, number>();
  for (const r of rows) by.set(catOf(r), (by.get(catOf(r)) ?? 0) + r.amount);
  return [...by.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
}
