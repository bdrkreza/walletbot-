"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * Marks every unseen notification of the signed-in user as seen: called when the bell is opened.
 * Kept in the database, so the user's other phones and browsers show them as seen too.
 */
export async function markNotificationsSeen(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  // RLS limits the update to this user's rows.
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  return { ok: !error };
}
