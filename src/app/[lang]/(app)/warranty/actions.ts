"use server";

import { revalidatePath } from "next/cache";
import { rowId, sentBefore } from "@/lib/client-id";
import { isDate, todayDhaka } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { MAX_MONTHS } from "@/lib/warranty";
import type { ActionResult } from "../entry-actions";

export interface WarrantyInput {
  id?: string;
  name: string;
  bought: string;
  months: number;
  seller?: string | null;
  amount?: number | null;
  note?: string | null;
  /** The expense it was bought with, when kept from one. */
  tx?: string | null;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]", "layout");
const clean = (v: unknown, most: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, most) || null;

export async function saveWarranty(input: WarrantyInput): Promise<ActionResult> {
  const t = await actionT();
  const name = clean(input.name, 60);
  if (!name) return { ok: false, message: t("জিনিসটার নাম দিন।", "Name the thing.") };
  if (!isDate(input.bought) || input.bought > todayDhaka()) return { ok: false, message: t("কেনার তারিখটা ঠিক নয়।", "Check the day it was bought.") };
  const months = Math.trunc(Number(input.months));
  if (!(months >= 1 && months <= MAX_MONTHS)) return { ok: false, message: t("ওয়ারেন্টি কত মাসের, তা দিন (২০ বছর পর্যন্ত)।", "Enter the warranty in months (up to 20 years).") };
  let amount: number | null = null;
  if (input.amount !== null && input.amount !== undefined && String(input.amount) !== "") {
    amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount < 0 || amount >= 1e11) return { ok: false, message: t("দামটা ঠিক নয়।", "Check the price.") };
    amount = Math.round(amount * 100) / 100;
  }
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const tx = input.tx && UUID.test(input.tx) ? input.tx : null;

  const row = { name, bought_on: input.bought, months, seller: clean(input.seller, 60), amount, note: clean(input.note, 200) };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase.from("warranties").update(row).eq("id", input.id)
    : await supabase.from("warranties").insert({ ...row, tx, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("আপডেট হয়েছে", "Updated") : t("ওয়ারেন্টি রাখা হলো", "Warranty kept") };
}

export async function deleteWarranty(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("warranties").delete().eq("id", id);
  if (error && !missingTable(error)) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}
