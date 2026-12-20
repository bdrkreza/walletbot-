"use server";

import { revalidatePath } from "next/cache";
import { getCatalog } from "@/lib/custom-categories";
import { isDate } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { rowId, sentBefore } from "@/lib/client-id";
import { createClient } from "@/lib/supabase/server";
import { tagQuery } from "@/lib/tags";
import type { ActionResult } from "../entry-actions";

export interface EventInput {
  id?: string;
  name: string;
  budget: number;
  startOn: string;
  endOn: string;
  categories: string[];
  /** "ঈদ" or "#ঈদ", or empty. */
  tag: string;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]/events", "page");
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export async function saveEvent(input: EventInput): Promise<ActionResult> {
  const t = await actionT();
  const name = String(input.name ?? "").trim().slice(0, 40);
  if (!name) return { ok: false, message: t("বাজেটের নাম দিন।", "Name the budget.") };
  const budget = Number(input.budget);
  if (!Number.isFinite(budget) || budget <= 0 || budget >= 1e9) return { ok: false, message: t("বাজেটের অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  if (!isDate(input.startOn) || !isDate(input.endOn)) return { ok: false, message: t("তারিখ দিন।", "Choose the dates.") };
  if (input.endOn < input.startOn) return { ok: false, message: t("শেষের তারিখ শুরুর আগে হতে পারে না।", "The end can't be before the start.") };
  if (days(input.startOn, input.endOn) > 366) return { ok: false, message: t("এক বছরের বেশি হবে না।", "At most a year.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("বাজেটটি পাওয়া যায়নি।", "Budget not found.") };
  const catalog = await getCatalog();
  const valid = catalog.names("expense");
  const categories = [...new Set((input.categories ?? []).filter((c) => valid.includes(c)))].slice(0, 40);
  const raw = String(input.tag ?? "").trim();
  const tag = raw ? tagQuery(raw.startsWith("#") ? raw : `#${raw}`) : null;
  if (raw && !tag) return { ok: false, message: t("ট্যাগে শুধু অক্ষর আর সংখ্যা, ফাঁকা ছাড়া।", "A tag is letters and digits, no spaces.") };

  const row = { name, budget, start_on: input.startOn, end_on: input.endOn, categories, tag: tag ? tag.slice(0, 40) : null };
  const supabase = await createClient();
  const { error } = input.id ? await supabase.from("event_budgets").update(row).eq("id", input.id) : await supabase.from("event_budgets").insert({ ...row, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("বাজেট আপডেট হয়েছে", "Budget updated") : t("নতুন বাজেট যোগ হয়েছে", "Budget added") };
}

export async function deleteEvent(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("বাজেটটি পাওয়া যায়নি।", "Budget not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("event_budgets").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("বাজেট মুছে ফেলা হয়েছে", "Budget deleted") };
}
