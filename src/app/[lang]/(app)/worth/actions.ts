"use server";

import { revalidatePath } from "next/cache";
import { ASSET_KINDS } from "@/lib/assets";
import { actionT } from "@/lib/i18n-action";
import { missingColumn, missingTable } from "@/lib/queries";
import { isMetal, readRates } from "@/lib/gold";
import { todayDhaka } from "@/lib/format";
import { rowId, sentBefore } from "@/lib/client-id";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";


export interface AssetInput {
  id?: string;
  name: string;
  kind: string;
  amount: number;
  /** Gold or silver: its weight in vori and its metal, so its value follows today's rate. */
  vori?: number | null;
  metal?: string | null;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]/worth", "page");

export async function saveAsset(input: AssetInput): Promise<ActionResult> {
  const t = await actionT();
  const name = String(input.name ?? "").trim().slice(0, 40);
  if (!name) return { ok: false, message: t("সম্পদের নাম দিন।", "Name the asset.") };
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount < 0 || amount >= 1e11) return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("সম্পদটি পাওয়া যায়নি।", "Asset not found.") };
  const kind = (ASSET_KINDS as readonly string[]).includes(input.kind) ? input.kind : "other";
  // A weight only for gold (and silver, kept under it), and only with its metal.
  const vori = kind === "gold" && isMetal(input.metal) ? Number(input.vori) : NaN;
  const weighed = Number.isFinite(vori) && vori > 0 && vori < 100_000;
  const row = { name, amount, kind };
  const metal = { vori: weighed ? Math.round(vori * 10_000) / 10_000 : null, metal: weighed ? input.metal : null };
  const supabase = await createClient();
  const write = (values: object) => (input.id ? supabase.from("assets").update(values).eq("id", input.id) : supabase.from("assets").insert({ ...values, ...rowId(input.clientId) }));
  let { error } = await write({ ...row, ...metal });
  // Before the gold migration has run: kept without the weight.
  if (error && (missingColumn(error, "vori") || missingColumn(error, "metal"))) ({ error } = await write(row));
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: input.id ? t("সম্পদ আপডেট হয়েছে", "Asset updated") : t("সম্পদ যোগ হয়েছে", "Asset added") };
}

/** Today's price of a vori of each metal, set by the user; a metal left empty has none. */
export async function saveMetalRates(rates: Record<string, number | null>): Promise<ActionResult> {
  const t = await actionT();
  const clean = readRates(rates);
  const supabase = await createClient();
  const { error } = await supabase.from("metal_rates").upsert({ rates: clean, set_on: todayDhaka(), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  // The worth and zakat screens both use it.
  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t("আজকের দর রাখা হলো", "Today's rates kept") };
}

export async function deleteAsset(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("সম্পদটি পাওয়া যায়নি।", "Asset not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("assets").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("সম্পদ মুছে ফেলা হয়েছে", "Asset deleted") };
}
