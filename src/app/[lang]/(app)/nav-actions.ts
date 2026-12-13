"use server";

import { parseNavLayout } from "@/lib/nav-layout";
import { missingColumn, missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * Saves the bottom bar to the account, so the user's other phones show it too. It is stored with
 * the time it was saved, so a phone takes it in only when it is newer than what that phone has.
 * Gives that time, 0 when there is nowhere to keep it yet (the migration has not run), or null
 * when it couldn't be saved: the phone keeps its own copy and tries again on the next load.
 * Nothing else on screen depends on it, so no screens are refreshed.
 */
export async function saveNavLayout(value: unknown): Promise<number | null> {
  const layout = parseNavLayout(value);
  if (!layout) return null;
  const at = Date.now();
  const supabase = await createClient();
  const { error } = await supabase
    .from("user_settings")
    .upsert({ nav_layout: { style: layout.style, slots: layout.slots, labels: layout.labels, at }, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    if (missingTable(error) || missingColumn(error, "nav_layout")) return 0;
    console.error("nav layout save failed", error.message);
    return null;
  }
  return at;
}
