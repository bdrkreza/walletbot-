"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { EXPENSE_CATEGORIES, colorFor } from "@/lib/categories";

export interface SaveBudgetResult {
  ok: boolean;
  message: string;
}

/** Sets (or, with null or 0, removes) one expense category's monthly budget. */
export async function saveBudget(name: string, amount: number | null): Promise<SaveBudgetResult> {
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(name)) {
    return { ok: false, message: "ক্যাটাগরিটি পাওয়া যায়নি।" };
  }
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount >= 1e9)) {
    return { ok: false, message: "অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।" };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("categories").upsert(
    {
      name,
      kind: "expense",
      color: colorFor(name),
      monthly_budget: amount && amount > 0 ? Math.round(amount * 100) / 100 : null,
    },
    { onConflict: "user_id,name" },
  );

  if (error) return { ok: false, message: "সেভ হয়নি। আবার চেষ্টা করুন।" };

  revalidatePath("/budget");
  revalidatePath("/dashboard");
  return { ok: true, message: amount ? "সীমা সেভ হয়েছে।" : "সীমা তুলে দেওয়া হয়েছে।" };
}
