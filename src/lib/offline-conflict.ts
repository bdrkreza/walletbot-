// Used by the Server Actions only (it takes their database client); not an action itself.
import type { ActionResult } from "@/app/[lang]/(app)/entry-actions";
import type { T } from "./i18n";
import type { createClient } from "./supabase/server";

/**
 * Why a change made offline found the entry other than the phone saw it: changed since (a
 * conflict: the newer change stands) or gone. A gone entry is reported as not a conflict for a
 * delete to count as done; an edit of it is refused either way.
 */
export async function conflictWith(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string,
  t: T,
  table: "transactions" | "debts" | "transfers" = "transactions",
): Promise<ActionResult> {
  const { data, error } = await supabase.from(table).select("id").eq("id", id).maybeSingle();
  if (error) return { ok: false, retry: true, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  return data
    ? {
        ok: false,
        conflict: true,
        message: t("এর মধ্যে অন্য কোথাও বদলানো হয়েছে, তাই এই বদল রাখা হয়নি", "It was changed elsewhere meanwhile, so this change was not kept"),
      }
    : { ok: false, message: t("এর মধ্যে অন্য কোথাও মুছে ফেলা হয়েছে", "It was deleted elsewhere meanwhile") };
}
