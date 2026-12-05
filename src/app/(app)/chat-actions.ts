"use server";

import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
