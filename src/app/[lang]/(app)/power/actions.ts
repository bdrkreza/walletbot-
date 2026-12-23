"use server";

import { revalidatePath } from "next/cache";
import { rowId, sentBefore } from "@/lib/client-id";
import { isDate, todayDhaka } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

export interface ReadingInput {
  on: string;
  reading: number;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]", "layout");

/** A meter reading; a second one on the same day takes the first's place. */
export async function saveReading(input: ReadingInput): Promise<ActionResult> {
  const t = await actionT();
  if (!isDate(input.on) || input.on > todayDhaka()) return { ok: false, message: t("তারিখটা ঠিক নয়।", "Check the date.") };
  const reading = Math.round(Number(input.reading) * 100) / 100;
  if (!Number.isFinite(reading) || reading < 0 || reading >= 1e9) return { ok: false, message: t("রিডিংটা ঠিক নয়।", "Check the reading.") };
  const supabase = await createClient();
  const { data: same } = await supabase.from("meter_readings").select("id").eq("read_on", input.on).maybeSingle();
  const { error } = same
    ? await supabase.from("meter_readings").update({ reading }).eq("id", same.id)
    : await supabase.from("meter_readings").insert({ read_on: input.on, reading, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: t("রিডিং রাখা হলো", "Reading kept") };
}

export async function deleteReading(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("meter_readings").delete().eq("id", id);
  if (error && !missingTable(error)) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}
