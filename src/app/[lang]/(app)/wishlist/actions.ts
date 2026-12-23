"use server";

import { revalidatePath } from "next/cache";
import { rowId, sentBefore } from "@/lib/client-id";
import { isDate, todayDhaka } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { addDays, MAX_WAIT, type WishState } from "@/lib/wishlist";
import type { ActionResult } from "../entry-actions";

export interface WishInput {
  id?: string;
  name: string;
  amount: number;
  note?: string | null;
  /** The day the wait ends. */
  until: string;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATES: WishState[] = ["waiting", "bought", "skipped", "saving"];
const refresh = () => revalidatePath("/[lang]", "layout");
const clean = (v: unknown, most: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, most) || null;
const pending = (t: (bn: string, en: string) => string): ActionResult => ({ ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") });

export async function saveWish(input: WishInput): Promise<ActionResult> {
  const t = await actionT();
  const name = clean(input.name, 60);
  if (!name) return { ok: false, message: t("কী কিনতে চান, তা লিখুন।", "Say what you want to buy.") };
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e11) return { ok: false, message: t("দামটা ঠিক নয়।", "Check the price.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const today = todayDhaka();
  // A new one waits from today; a changed one keeps the day it was written, so only the end moves.
  if (!isDate(input.until) || input.until < (input.id ? addDays(today, -MAX_WAIT) : today) || input.until > addDays(today, MAX_WAIT)) {
    return { ok: false, message: t("কত দিন ভাববেন, তা ঠিক নয়।", "Check how long to wait.") };
  }
  const row = { name, amount, note: clean(input.note, 200), until: input.until };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase.from("wishes").update(row).eq("id", input.id)
    : await supabase.from("wishes").insert({ ...row, since: today, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return pending(t);
    // A change that moves the end before the day it was written breaks the table's check.
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("আপডেট হয়েছে", "Updated") : t("তালিকায় রাখা হলো", "Added to the list") };
}

/**
 * What was decided: bought, skipped (not needed), saving (made a goal), or waiting again, until
 * `until` (another week to think, or a decision taken back).
 */
export async function decideWish(id: string, state: WishState, until?: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id)) || !STATES.includes(state)) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const today = todayDhaka();
  const row: Record<string, unknown> = { state, decided_on: state === "waiting" ? null : today };
  if (state === "waiting") {
    if (!isDate(until) || until < today || until > addDays(today, MAX_WAIT)) return { ok: false, message: t("তারিখটা ঠিক নয়।", "Check the date.") };
    row.until = until;
  }
  const supabase = await createClient();
  const { error } = await supabase.from("wishes").update(row).eq("id", id);
  if (error) return missingTable(error) ? pending(t) : { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  refresh();
  return { ok: true, message: t("সেভ হয়েছে", "Saved") };
}

export async function deleteWish(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("wishes").delete().eq("id", id);
  if (error && !missingTable(error)) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}
