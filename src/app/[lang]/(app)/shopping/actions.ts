"use server";

import { revalidatePath } from "next/cache";
import { rowId, sentBefore } from "@/lib/client-id";
import { actionT } from "@/lib/i18n-action";
import { isUnit, itemName } from "@/lib/prices";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

export interface ShoppingInput {
  id?: string;
  name: string;
  qty: number | null;
  unit: string | null;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Only the list itself shows these; the expense written for one goes through saveEntry.
const refresh = () => revalidatePath("/[lang]/shopping", "page");

export async function saveShoppingItem(input: ShoppingInput): Promise<ActionResult> {
  const t = await actionT();
  const name = itemName(String(input.name ?? ""));
  if (!name) return { ok: false, message: t("কী কিনবেন, লিখুন।", "Write what to buy.") };
  const qty = input.qty === null || input.qty === undefined ? null : Number(input.qty);
  const unit = qty === null ? null : isUnit(input.unit) ? input.unit : null;
  if (qty !== null && (!Number.isFinite(qty) || qty <= 0 || qty > 100_000 || !unit)) return { ok: false, message: t("পরিমাণটি ঠিক নয়।", "Check the quantity.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("জিনিসটি পাওয়া যায়নি।", "Not found.") };

  const row = { name, qty, unit };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase.from("shopping_items").update(row).eq("id", input.id)
    : await supabase.from("shopping_items").insert({ ...row, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("আপডেট হয়েছে", "Updated") : t("তালিকায় যোগ হলো", "Added to the list") };
}

/**
 * Ticked as bought (with what was paid and the expense written for it, when one was), or put back
 * on the list. Says which way, so a second send does nothing more.
 */
export async function setBought(id: string, done: boolean, amount: number | null, tx: string | null): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("জিনিসটি পাওয়া যায়নি।", "Not found.") };
  const paid = done && amount !== null && Number.isFinite(Number(amount)) && Number(amount) > 0 && Number(amount) < 1e9 ? Math.round(Number(amount) * 100) / 100 : null;
  const entry = done && typeof tx === "string" && UUID.test(tx) ? tx : null;
  const supabase = await createClient();
  const { error } = await supabase
    .from("shopping_items")
    .update(done ? { done: true, amount: paid, tx: entry, done_at: new Date().toISOString() } : { done: false, amount: null, tx: null, done_at: null })
    .eq("id", id);
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  refresh();
  return { ok: true, message: done ? t("কেনা হয়েছে", "Bought") : t("আবার তালিকায়", "Back on the list") };
}

export async function deleteShoppingItem(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("জিনিসটি পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_items").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}

/** Takes the bought things off the list (the expenses written for them stay). */
export async function clearBought(ids: string[]): Promise<ActionResult> {
  const t = await actionT();
  const list = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && UUID.test(id)).slice(0, 500) : [];
  if (!list.length) return { ok: true, message: t("মুছে ফেলা হয়েছে", "Cleared") };
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_items").delete().in("id", list).eq("done", true);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't clear. Please try again.") };
  refresh();
  return { ok: true, message: t("কেনা জিনিসগুলো সরানো হলো", "Bought items cleared") };
}
