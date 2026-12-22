"use server";

import { revalidatePath } from "next/cache";
import { rowId, sentBefore } from "@/lib/client-id";
import { isDepositKind, PAYOUTS } from "@/lib/deposits";
import { isDate } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

export interface DepositInput {
  id?: string;
  kind: string;
  name: string;
  amount: number;
  rate: number;
  start: string;
  months: number;
  every: number;
  tax: number;
  closed?: boolean;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The net worth and the upcoming list count these too.
const refresh = () => revalidatePath("/[lang]", "layout");

export async function saveDeposit(input: DepositInput): Promise<ActionResult> {
  const t = await actionT();
  const kind = isDepositKind(input.kind) ? input.kind : null;
  if (!kind) return { ok: false, message: t("ধরন বেছে নিন।", "Pick a kind.") };
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (!name) return { ok: false, message: t("নাম দিন, যেমন ব্যাংকের নাম।", "Give it a name, such as the bank's.") };
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount >= 1e11) return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  const rate = Number(input.rate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 50) return { ok: false, message: t("মুনাফার হার ০ থেকে ৫০% এর মধ্যে দিন।", "Enter a profit rate from 0 to 50%.") };
  if (!isDate(input.start)) return { ok: false, message: t("শুরুর তারিখটি ঠিক নয়।", "Enter a valid start date.") };
  const months = Math.round(Number(input.months));
  if (!Number.isFinite(months) || months < 1 || months > 360) return { ok: false, message: t("মেয়াদ ১ থেকে ৩৬০ মাসের মধ্যে দিন।", "Enter a term from 1 to 360 months.") };
  const tax = Number(input.tax);
  if (!Number.isFinite(tax) || tax < 0 || tax > 100) return { ok: false, message: t("করের হার ঠিক নয়।", "Enter a valid tax rate.") };
  // Only sanchayapatra pays profit on the way.
  const every = kind === "sanchay" && (PAYOUTS as readonly number[]).includes(Number(input.every)) ? Number(input.every) : 0;
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };

  const row = { kind, name, amount, rate, start_on: input.start, months, every, tax, closed: !!input.closed };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase.from("deposits").update(row).eq("id", input.id)
    : await supabase.from("deposits").insert({ ...row, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("আপডেট হয়েছে", "Updated") : t("যোগ হয়েছে", "Added") };
}

export async function deleteDeposit(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("deposits").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}
