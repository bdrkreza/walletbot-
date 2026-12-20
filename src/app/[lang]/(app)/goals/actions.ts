"use server";

import { revalidatePath } from "next/cache";
import { CUSTOM_COLORS } from "@/lib/categories";
import { isDate } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { rowId, sentBefore } from "@/lib/client-id";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

export interface GoalInput {
  id?: string;
  name: string;
  target: number;
  deadline: string;
  color: string;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]/goals", "page");

export async function saveGoal(input: GoalInput): Promise<ActionResult> {
  const t = await actionT();
  const name = String(input.name ?? "").trim().slice(0, 40);
  if (!name) return { ok: false, message: t("লক্ষ্যের নাম দিন।", "Name the goal.") };
  const target = Number(input.target);
  if (!Number.isFinite(target) || target <= 0 || target >= 1e9) return { ok: false, message: t("লক্ষ্যের অঙ্কটি ঠিক নয়।", "Enter a valid target.") };
  if (input.deadline && !isDate(input.deadline)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("লক্ষ্যটি পাওয়া যায়নি।", "Goal not found.") };
  const row = {
    name,
    target,
    deadline: input.deadline || null,
    color: CUSTOM_COLORS.some((c) => c.color === input.color) ? input.color : CUSTOM_COLORS[0].color,
  };
  const supabase = await createClient();
  const { error } = input.id ? await supabase.from("goals").update(row).eq("id", input.id) : await supabase.from("goals").insert({ ...row, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("লক্ষ্য আপডেট হয়েছে", "Goal updated") : t("নতুন লক্ষ্য যোগ হয়েছে", "Goal added") };
}

/**
 * Puts money aside for a goal, or (with a negative amount) takes some back out. `seen`, for one
 * kept offline: what the goal held as the phone saw it; added only if it still holds that, so a
 * second send of it adds nothing, and money put in elsewhere meanwhile isn't counted twice.
 */
export async function addToGoal(id: string, amount: number, seen?: number): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("লক্ষ্যটি পাওয়া যায়নি।", "Goal not found.") };
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) >= 1e9) return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  const supabase = await createClient();
  const { data, error: readError } = await supabase.from("goals").select("saved, target").eq("id", id).maybeSingle();
  if (readError || !data) return { ok: false, message: t("লক্ষ্যটি পাওয়া যায়নি।", "Goal not found.") };
  if (seen !== undefined && (!Number.isFinite(seen) || Math.round(Number(data.saved) * 100) !== Math.round(seen * 100))) {
    return { ok: false, conflict: true, message: t("এর মধ্যে অন্য কোথাও বদলানো হয়েছে, তাই এই বদল রাখা হয়নি", "It was changed elsewhere meanwhile, so this change was not kept") };
  }
  const saved = Math.max(0, Math.round((Number(data.saved) + amount) * 100) / 100);
  // Only if nobody changed it meanwhile (another tab), so no deposit is lost.
  const { data: updated, error } = await supabase.from("goals").update({ saved }).eq("id", id).eq("saved", data.saved).select("id");
  if (error || !updated?.length) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  refresh();
  if (amount > 0 && saved >= Number(data.target)) return { ok: true, message: t("অভিনন্দন! লক্ষ্য পূরণ হয়েছে 🎉", "Congratulations! Goal reached 🎉") };
  return { ok: true, message: amount > 0 ? t("জমা হয়েছে", "Added") : t("তুলে নেওয়া হয়েছে", "Taken out") };
}

export async function deleteGoal(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("লক্ষ্যটি পাওয়া যায়নি।", "Goal not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("goals").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("লক্ষ্য মুছে ফেলা হয়েছে", "Goal deleted") };
}
