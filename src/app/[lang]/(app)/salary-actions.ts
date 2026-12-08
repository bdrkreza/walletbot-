"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addSalaryIfDue } from "@/lib/salary";

/** Called once per visit from the app shell; adds this month's salary when it is due. */
export async function applyAutoSalary(): Promise<{ added: number | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { added: null };

  try {
    const result = await addSalaryIfDue(supabase, user.id);
    if (result.added) {
      revalidatePath("/[lang]/dashboard", "page");
      revalidatePath("/[lang]", "page");
      revalidatePath("/[lang]/budget", "page");
      revalidatePath("/[lang]/voice", "page");
    }
    return result;
  } catch (error) {
    console.error("auto salary failed", error);
    return { added: null };
  }
}
