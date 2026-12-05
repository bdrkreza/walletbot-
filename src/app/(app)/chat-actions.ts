"use server";

import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Deletes the signed-in user's whole chat history. Saved transactions and debts are
 * separate tables and are not touched.
 */
export async function clearChatHistory(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  // RLS limits the delete to this user's rows; PostgREST just needs some filter.
  const { error } = await supabase.from("chat_messages").delete().not("id", "is", null);
  return { ok: !error };
}

/** Marks a pending entries card as cancelled so it stays cancelled after a reload. */
export async function cancelChatMessage(id: string): Promise<void> {
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  // RLS limits this to the signed-in user's own rows; only pending cards can be cancelled.
  await supabase
    .from("chat_messages")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("status", "pending");
}
