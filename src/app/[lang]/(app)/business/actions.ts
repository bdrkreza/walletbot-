"use server";

import { revalidatePath } from "next/cache";
import { BIZ_NOTE_MAX, cleanParty, isBizKind, needsParty, type BizKind } from "@/lib/business";
import { rowId, sentBefore } from "@/lib/client-id";
import { isDate, todayDhaka } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

export interface BizInput {
  id?: string;
  kind: BizKind;
  amount: number;
  party?: string | null;
  credit?: boolean;
  note?: string | null;
  date: string;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]", "layout");

export async function saveBizEntry(input: BizInput): Promise<ActionResult> {
  const t = await actionT();
  if (!isBizKind(input.kind)) return { ok: false, message: t("কী ধরনের হিসাব, তা বাছুন।", "Choose what kind of line it is.") };
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e11) return { ok: false, message: t("টাকার পরিমাণ দিন।", "Enter the amount.") };
  if (!isDate(input.date) || input.date > todayDhaka()) return { ok: false, message: t("তারিখটা ঠিক নয়।", "Check the date.") };
  const credit = (input.kind === "sale" || input.kind === "cost") && input.credit === true;
  const party = cleanParty(input.party) || null;
  if (needsParty(input.kind, credit) && !party) return { ok: false, message: t("কার কাছে বা কাকে, তার নাম দিন।", "Name who it is with.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const note = String(input.note ?? "").trim().replace(/\s+/g, " ").slice(0, BIZ_NOTE_MAX) || null;

  const row = { kind: input.kind, amount, party, credit, note, occurred_on: input.date };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase.from("biz_entries").update(row).eq("id", input.id)
    : await supabase.from("biz_entries").insert({ ...row, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("আপডেট হয়েছে", "Updated") : t("খাতায় লেখা হলো", "Written in the book") };
}

export async function deleteBizEntry(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("biz_entries").delete().eq("id", id);
  if (error && !missingTable(error)) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}
