"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addRecurringIfDue } from "@/lib/recurring";
import { addSalaryIfDue } from "@/lib/salary";

export interface AutoAdded {
  /** The salary added, or null. */
  added: number | null;
  /** Repeating entries added (rent, bills, ...). */
  recurring: number;
}

/** Called once per visit from the app shell; adds this month's salary and repeating entries when due. */
export async function applyAutoSalary(): Promise<AutoAdded> {
  const supabase = await createClient();
  // Checked on the server itself (the login's signature), without asking the auth server: this
  // runs on every app open, and that round trip was time the user waited for nothing.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims.sub ? { id: data.claims.sub } : null;
  if (!user) return { added: null, recurring: 0 };

  const [salary, recurring] = await Promise.all([
    addSalaryIfDue(supabase, user.id).catch((error) => {
      console.error("auto salary failed", error);
      return { added: null };
    }),
    addRecurringIfDue(supabase).catch((error) => {
      console.error("recurring entries failed", error);
      return { count: 0, total: 0 };
    }),
  ]);
  if (salary.added || recurring.count) revalidatePath("/[lang]", "layout");
  return { added: salary.added, recurring: recurring.count };
}
