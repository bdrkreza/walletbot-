"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function revalidateAll() {
  revalidatePath("/entries");
  revalidatePath("/dashboard");
}

export async function deleteTransaction(formData: FormData) {
  const id = formData.get("id");
  if (typeof id !== "string") return;
  const supabase = await createClient();
  // RLS limits this to the signed-in user's own rows.
  await supabase.from("transactions").delete().eq("id", id);
  revalidateAll();
}

export async function deleteDebt(formData: FormData) {
  const id = formData.get("id");
  if (typeof id !== "string") return;
  const supabase = await createClient();
  await supabase.from("debts").delete().eq("id", id);
  revalidateAll();
}

/** Undo of settleDebt: puts a settled debt back on the open list. */
export async function unsettleDebt(formData: FormData) {
  const id = formData.get("id");
  if (typeof id !== "string") return;
  const supabase = await createClient();
  await supabase.from("debts").update({ settled: false }).eq("id", id);
  revalidateAll();
}

export async function settleDebt(formData: FormData) {
  const id = formData.get("id");
  if (typeof id !== "string") return;
  const supabase = await createClient();
  await supabase.from("debts").update({ settled: true }).eq("id", id);
  revalidateAll();
}
