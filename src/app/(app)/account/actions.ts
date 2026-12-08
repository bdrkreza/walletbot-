"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** Sets the name shown in the header and the chat greeting. */
export async function updateName(name: string): Promise<{ ok: boolean; message: string }> {
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) return { ok: false, message: "নাম দিন।" };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { full_name: clean } });
  if (error) return { ok: false, message: "সেভ হয়নি। আবার চেষ্টা করুন।" };
  // The header reads the name from the session token, so get one that carries the new name.
  await supabase.auth.refreshSession();
  revalidatePath("/", "layout");
  return { ok: true, message: "নাম সেভ হয়েছে" };
}
