"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { EXPENSE_CATEGORIES, colorFor } from "@/lib/categories";
import { parseAmountInput } from "@/lib/budget";

export interface BudgetState {
  status: "idle" | "ok" | "error";
  message: string;
}

export async function saveBudgets(
  _prev: BudgetState,
  formData: FormData,
): Promise<BudgetState> {
  const rows: {
    name: string;
    kind: "expense";
    color: string;
    monthly_budget: number | null;
  }[] = [];

  for (let i = 0; i < EXPENSE_CATEGORIES.length; i++) {
    const name = EXPENSE_CATEGORIES[i];
    const raw = formData.get(`budget-${i}`);
    const value = parseAmountInput(typeof raw === "string" ? raw : "");

    if (Number.isNaN(value) || (value !== null && value >= 1e9)) {
      return { status: "error", message: `“${name}”-এর অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।` };
    }
    // Blank clears the budget; 0 is treated the same as no budget.
    rows.push({
      name,
      kind: "expense",
      color: colorFor(name),
      monthly_budget: value && value > 0 ? value : null,
    });
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("categories")
    .upsert(rows, { onConflict: "user_id,name" });

  if (error) {
    return { status: "error", message: "সেভ হয়নি। আবার চেষ্টা করুন।" };
  }

  revalidatePath("/budget");
  revalidatePath("/dashboard");
  return { status: "ok", message: "বাজেট সেভ হয়েছে।" };
}
