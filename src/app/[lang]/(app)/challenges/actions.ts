"use server";

import { revalidatePath } from "next/cache";
import { daysIn, isChallengeKind, MAX_DAYS, weeksOf } from "@/lib/challenges";
import { rowId, sentBefore } from "@/lib/client-id";
import { getCatalog } from "@/lib/custom-categories";
import { isDate } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

export interface ChallengeInput {
  id?: string;
  kind: string;
  name: string;
  start: string;
  end: string;
  /** nospend: days to reach; cap: the most to spend. */
  target: number;
  category?: string | null;
  /** save: week 1's amount. */
  step?: number | null;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]", "layout");

export async function saveChallenge(input: ChallengeInput): Promise<ActionResult> {
  const t = await actionT();
  const kind = isChallengeKind(input.kind) ? input.kind : null;
  if (!kind) return { ok: false, message: t("ধরন বেছে নিন।", "Pick a kind.") };
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (!name) return { ok: false, message: t("একটা নাম দিন।", "Give it a name.") };
  if (!isDate(input.start) || !isDate(input.end) || input.end < input.start) return { ok: false, message: t("তারিখগুলো ঠিক নয়।", "Check the dates.") };
  const days = daysIn(input.start, input.end);
  if (days > MAX_DAYS) return { ok: false, message: t("চ্যালেঞ্জ এক বছরের বেশি হতে পারে না।", "A challenge can run a year at most.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("চ্যালেঞ্জটি পাওয়া যায়নি।", "Not found.") };

  let target = 0;
  let category: string | null = null;
  let step: number | null = null;
  if (kind === "nospend") {
    target = Math.round(Number(input.target));
    if (!Number.isFinite(target) || target < 1 || target > days) return { ok: false, message: t("কত দিন খরচ ছাড়া থাকবেন, তা চ্যালেঞ্জের দিনের মধ্যে দিন।", "Enter the days without spending, within the challenge's days.") };
  } else if (kind === "cap") {
    target = Number(input.target);
    if (!Number.isFinite(target) || target < 1 || target >= 1e11) return { ok: false, message: t("সর্বোচ্চ কত খরচ, তা দিন।", "Enter the most to spend.") };
    target = Math.round(target * 100) / 100;
    category = String(input.category ?? "");
    const catalog = await getCatalog();
    if (!catalog.names("expense").includes(category)) return { ok: false, message: t("একটা খরচের খাত বেছে নিন।", "Pick an expense category.") };
  } else {
    step = Number(input.step);
    if (!Number.isFinite(step) || step < 1 || step >= 1e9) return { ok: false, message: t("প্রথম সপ্তাহে কত রাখবেন, তা দিন।", "Enter what to put aside in week 1.") };
    step = Math.round(step * 100) / 100;
    if (weeksOf(input.start, input.end) > 53) return { ok: false, message: t("চ্যালেঞ্জ এক বছরের বেশি হতে পারে না।", "A challenge can run a year at most.") };
  }

  const row = { kind, name, start_on: input.start, end_on: input.end, target, category, step };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase.from("challenges").update(row).eq("id", input.id)
    : await supabase.from("challenges").insert({ ...row, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("আপডেট হয়েছে", "Updated") : t("চ্যালেঞ্জ শুরু হলো", "Challenge started") };
}

/**
 * A week of a weekly savings challenge marked as put aside, or unmarked. Says which way, so a
 * second send of the same change does nothing more.
 */
export async function markWeek(id: string, week: number, on: boolean): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id) || !Number.isInteger(week) || week < 1 || week > 53) return { ok: false, message: t("চ্যালেঞ্জটি পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { data, error } = await supabase.from("challenges").select("ticks").eq("id", id).maybeSingle();
  if (error || !data) return { ok: false, message: t("চ্যালেঞ্জটি পাওয়া যায়নি।", "Not found.") };
  const ticks = new Set((data.ticks as number[] | null) ?? []);
  if (on) ticks.add(week);
  else ticks.delete(week);
  const { error: e } = await supabase
    .from("challenges")
    .update({ ticks: [...ticks].sort((a, b) => a - b) })
    .eq("id", id);
  if (e) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  refresh();
  return { ok: true, message: on ? t("জমা হলো", "Marked as saved") : t("চিহ্ন তুলে দেওয়া হলো", "Unmarked") };
}

export async function deleteChallenge(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("চ্যালেঞ্জটি পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("challenges").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}
