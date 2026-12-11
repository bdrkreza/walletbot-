import type { SupabaseClient } from "@supabase/supabase-js";
import { getCatalog } from "./custom-categories";
import { todayDhaka } from "./format";
import { missingTable, writeTx } from "./queries";
import { monthsDue, salaryDate } from "./salary";
import { isWallet, type WalletId } from "./wallets";

export interface Recurring {
  id: string;
  kind: "expense" | "income";
  amount: number;
  category: string;
  sub: string | null;
  wallet: WalletId;
  note: string | null;
  day: number;
  lastMonth: string | null;
  active: boolean;
}

const COLS = "id, kind, amount, category, subcategory, wallet, note, day, last_month, active";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toRecurring = (r: any): Recurring => ({
  id: r.id as string,
  kind: r.kind === "income" ? "income" : "expense",
  amount: Number(r.amount),
  category: r.category as string,
  sub: (r.subcategory as string | null) ?? null,
  wallet: isWallet(r.wallet) ? r.wallet : "cash",
  note: (r.note as string | null) ?? null,
  day: Number(r.day),
  lastMonth: (r.last_month as string | null) ?? null,
  active: !!r.active,
});

/** The user's repeating entries, by day of the month; `missing` until the migration has run. */
export async function getRecurring(supabase: SupabaseClient): Promise<{ items: Recurring[]; missing: boolean }> {
  const { data, error } = await supabase.from("recurring").select(COLS).order("day").order("created_at");
  if (error) {
    if (missingTable(error)) return { items: [], missing: true };
    throw new Error(error.message);
  }
  return { items: (data ?? []).map(toRecurring), missing: false };
}

/** Whether an entry is due and not added yet: this month's, or one missed in an earlier month. */
export const isDue = (r: Recurring, today = todayDhaka()) => r.active && monthsDue(r.lastMonth, r.day, today).length > 0;

/**
 * Adds every repeating entry whose day has come and that is not added yet, for this month and any
 * month missed because the app wasn't opened in time (see monthsDue). Each month of each entry is
 * claimed with a conditional update first, so two calls at once add it once.
 */
export async function addRecurringIfDue(supabase: SupabaseClient): Promise<{ count: number; total: number }> {
  const { items } = await getRecurring(supabase);
  const today = todayDhaka();
  const due = items.filter((r) => isDue(r, today));
  if (due.length === 0) return { count: 0, total: 0 };

  const catalog = await getCatalog();
  let count = 0;
  let total = 0;
  for (const r of due) {
    let before = r.lastMonth;
    for (const month of monthsDue(r.lastMonth, r.day, today)) {
      const { data: claimed, error: claimError } = await supabase
        .from("recurring")
        .update({ last_month: month })
        .eq("id", r.id)
        .or(`last_month.is.null,last_month.lt.${month}`)
        .select("id");
      if (claimError || !claimed || claimed.length === 0) break;
      const undo = () => supabase.from("recurring").update({ last_month: before }).eq("id", r.id);

      const { data: cat, error: catError } = await supabase
        .from("categories")
        .upsert({ name: r.category, kind: r.kind, color: catalog.colorFor(r.category) }, { onConflict: "user_id,name" })
        .select("id")
        .single();
      if (catError) {
        await undo();
        break;
      }

      const { error } = await writeTx(
        {
          category_id: cat.id,
          kind: r.kind,
          amount: r.amount,
          note: r.note || r.category,
          source: "text",
          occurred_on: salaryDate(month, r.day),
          wallet: r.wallet,
          subcategory: catalog.validSub(r.category, r.sub),
        },
        (v) => supabase.from("transactions").insert(v),
      );
      if (error) {
        await undo();
        break;
      }
      count++;
      total += r.amount;
      before = month;
    }
  }
  return { count, total };
}
