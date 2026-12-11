import type { SupabaseClient } from "@supabase/supabase-js";
import { colorFor } from "./categories";
import { shiftMonth, todayDhaka } from "./format";
import { getSettings, writeTx } from "./queries";

export const SALARY_CATEGORY = "বেতন";
export const SALARY_NOTE = "মাসিক বেতন (নিজে থেকে যোগ)";

/** The day this month's salary falls on: the set day, or the month's last day if it is shorter. */
export function salaryDate(month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** At most this many missed months are added at once (say, after a long time away). */
const CATCH_UP_MONTHS = 3;

/**
 * The months, oldest first, whose entry on `day` has come by `today` and was not added yet:
 * those after `last` (the month last added) up to this one. A month the app was not opened in
 * is not skipped. With no `last` (just set up), only this month counts: nothing is backdated.
 */
export function monthsDue(last: string | null, day: number, today = todayDhaka()): string[] {
  const now = today.slice(0, 7);
  const earliest = shiftMonth(now, -(CATCH_UP_MONTHS - 1));
  let m = last ? shiftMonth(last, 1) : now;
  if (m < earliest) m = earliest;
  const out: string[] = [];
  for (; m <= now; m = shiftMonth(m, 1)) if (salaryDate(m, day) <= today) out.push(m);
  return out;
}

/**
 * The "last added" month to store when something monthly is turned back on: last month, unless a
 * later one was already added. Only this month's entry (once its day comes) is added then, not the
 * months it was off for.
 */
export function resumeFrom(last: string | null, today = todayDhaka()): string {
  const prev = shiftMonth(today.slice(0, 7), -1);
  return last && last > prev ? last : prev;
}

/**
 * Adds the salary as income for each month it is due and not added yet: this month once its day
 * has come, and any month missed because the app wasn't opened between its day and the month's end.
 * Safe to call often: each month is claimed with a conditional update first, so two calls at
 * once still add it only once. It goes into the wallet the last salary went into.
 */
export async function addSalaryIfDue(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ added: number | null }> {
  const settings = await getSettings(supabase);
  if (settings.missing || !settings.salaryAmount || !settings.salaryDay) return { added: null };
  const months = monthsDue(settings.salaryLastMonth, settings.salaryDay);
  if (months.length === 0) return { added: null };

  const { data: cat, error: catError } = await supabase
    .from("categories")
    .upsert(
      { name: SALARY_CATEGORY, kind: "income", color: colorFor(SALARY_CATEGORY) },
      { onConflict: "user_id,name" },
    )
    .select("id")
    .single();
  if (catError) return { added: null };

  // The wallet the salary arrives in: where the last one went (cash when there is none yet).
  const { data: last } = await supabase
    .from("transactions")
    .select("wallet")
    .eq("category_id", cat.id)
    .eq("kind", "income")
    .order("occurred_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  const wallet = typeof last?.wallet === "string" ? last.wallet : "cash";

  let added = 0;
  let before = settings.salaryLastMonth;
  for (const month of months) {
    // Claim the month. Only one caller gets a row back.
    const { data: claimed, error: claimError } = await supabase
      .from("user_settings")
      .update({ salary_last_month: month, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .or(`salary_last_month.is.null,salary_last_month.lt.${month}`)
      .select("user_id");
    if (claimError || !claimed || claimed.length === 0) break;

    const { error } = await writeTx(
      {
        category_id: cat.id,
        kind: "income",
        amount: settings.salaryAmount,
        note: SALARY_NOTE,
        source: "text",
        occurred_on: salaryDate(month, settings.salaryDay),
        wallet,
      },
      (v) => supabase.from("transactions").insert(v),
    );
    if (error) {
      await supabase.from("user_settings").update({ salary_last_month: before }).eq("user_id", userId);
      break;
    }
    added += settings.salaryAmount;
    before = month;
  }
  return { added: added || null };
}
