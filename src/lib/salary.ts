import type { SupabaseClient } from "@supabase/supabase-js";
import { colorFor } from "./categories";
import { todayDhaka } from "./format";
import { getSettings } from "./queries";

export const SALARY_CATEGORY = "বেতন";
export const SALARY_NOTE = "মাসিক বেতন (নিজে থেকে যোগ)";

/** The day this month's salary falls on: the set day, or the month's last day if it is shorter. */
export function salaryDate(month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/**
 * Adds this month's salary as income if it is due and not added yet.
 * Safe to call often: the month is claimed with a conditional update first, so two
 * calls at once still add it only once.
 */
export async function addSalaryIfDue(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ added: number | null }> {
  const settings = await getSettings(supabase);
  if (settings.missing || !settings.salaryAmount || !settings.salaryDay) return { added: null };

  const today = todayDhaka();
  const month = today.slice(0, 7);
  const date = salaryDate(month, settings.salaryDay);
  if (today < date || settings.salaryLastMonth === month) return { added: null };

  // Claim the month. Only one caller gets a row back.
  const { data: claimed, error: claimError } = await supabase
    .from("user_settings")
    .update({ salary_last_month: month, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .or(`salary_last_month.is.null,salary_last_month.neq.${month}`)
    .select("user_id");
  if (claimError || !claimed || claimed.length === 0) return { added: null };

  const undo = () =>
    supabase
      .from("user_settings")
      .update({ salary_last_month: settings.salaryLastMonth })
      .eq("user_id", userId);

  const { data: cat, error: catError } = await supabase
    .from("categories")
    .upsert(
      { name: SALARY_CATEGORY, kind: "income", color: colorFor(SALARY_CATEGORY) },
      { onConflict: "user_id,name" },
    )
    .select("id")
    .single();
  if (catError) {
    await undo();
    return { added: null };
  }

  const { error } = await supabase.from("transactions").insert({
    category_id: cat.id,
    kind: "income",
    amount: settings.salaryAmount,
    note: SALARY_NOTE,
    source: "text",
    occurred_on: date,
  });
  if (error) {
    await undo();
    return { added: null };
  }

  return { added: settings.salaryAmount };
}
