"use server";

import { revalidatePath } from "next/cache";
import { rowId, sentBefore } from "@/lib/client-id";
import { getCatalog } from "@/lib/custom-categories";
import { isDate } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { cleanCode } from "@/lib/ledger";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]/family", "page");
const nameOf = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, 40);

export interface LedgerEntryInput {
  ledger: string;
  amount: number;
  category: string;
  note: string;
  date: string;
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

/** A new shared ledger, with its maker as owner. */
export async function createLedger(name: string, me: string): Promise<ActionResult & { id?: string }> {
  const t = await actionT();
  const title = nameOf(name);
  const mine = nameOf(me);
  if (!title) return { ok: false, message: t("খাতার একটা নাম দিন।", "Give the ledger a name.") };
  if (!mine) return { ok: false, message: t("খাতায় আপনার নাম কী দেখাবে, লিখুন।", "Write the name you go by in it.") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_ledger", { p_name: title, p_me: mine });
  if (error) {
    if (/too many ledgers/.test(error.message)) return { ok: false, message: t("সর্বোচ্চ ৫টা খাতায় থাকা যায়।", "You can be in 5 ledgers at most.") };
    if (/function|does not exist/.test(error.message)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("খাতা খোলা গেল না। আবার চেষ্টা করুন।", "Couldn't make the ledger. Please try again.") };
  }
  refresh();
  return { ok: true, message: t("খাতা খোলা হলো", "Ledger made"), id: data as string };
}

/** Joins the ledger an invite code is for. */
export async function joinLedger(code: string, me: string): Promise<ActionResult & { id?: string }> {
  const t = await actionT();
  const clean = cleanCode(code);
  const mine = nameOf(me);
  if (clean.length !== 8) return { ok: false, message: t("কোডটি ৮ অক্ষরের।", "The code has 8 letters.") };
  if (!mine) return { ok: false, message: t("খাতায় আপনার নাম কী দেখাবে, লিখুন।", "Write the name you go by in it.") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_ledger", { p_code: clean, p_me: mine });
  if (error) {
    if (/too many tries/.test(error.message)) return { ok: false, message: t("অনেকবার চেষ্টা হয়েছে। এক ঘণ্টা পরে আবার চেষ্টা করুন।", "Too many tries. Try again in an hour.") };
    if (/ledger full/.test(error.message)) return { ok: false, message: t("খাতাটিতে ৬ জন আছেন, আর জায়গা নেই।", "That ledger already has 6 members.") };
    if (/too many ledgers/.test(error.message)) return { ok: false, message: t("সর্বোচ্চ ৫টা খাতায় থাকা যায়।", "You can be in 5 ledgers at most.") };
    return { ok: false, message: t("যোগ দেওয়া গেল না। আবার চেষ্টা করুন।", "Couldn't join. Please try again.") };
  }
  if (!data) return { ok: false, message: t("কোডটি ঠিক নয়, বা এর মেয়াদ শেষ।", "That code is wrong or has run out.") };
  refresh();
  return { ok: true, message: t("খাতায় যোগ দিলেন", "You joined the ledger"), id: data as string };
}

/** A fresh invite code, for the ledger's owner; any older unused one stops working. */
export async function makeInvite(ledger: string): Promise<ActionResult & { code?: string }> {
  const t = await actionT();
  if (!UUID.test(ledger)) return { ok: false, message: t("খাতাটি পাওয়া যায়নি।", "Ledger not found.") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ledger_invite", { p_ledger: ledger });
  if (error || typeof data !== "string") return { ok: false, message: t("শুধু খাতার মালিক কোড বানাতে পারেন।", "Only the ledger's owner can make a code.") };
  refresh();
  return { ok: true, message: t("নতুন কোড তৈরি হলো", "New code made"), code: data };
}

export async function addLedgerEntry(input: LedgerEntryInput): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(input.ledger)) return { ok: false, message: t("খাতাটি পাওয়া যায়নি।", "Ledger not found.") };
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount < 0.01 || amount >= 1e9) return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  if (!isDate(input.date)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  const catalog = await getCatalog();
  const category = String(input.category ?? "");
  if (!catalog.names("expense").includes(category)) return { ok: false, message: t("খাত নির্বাচন করুন।", "Choose a category.") };
  const note = String(input.note ?? "").trim().slice(0, 100);
  const supabase = await createClient();
  // RLS lets it in only for a ledger the account is in, written as itself.
  const { error } = await supabase
    .from("ledger_entries")
    .insert({ ledger_id: input.ledger, amount: Math.round(amount * 100) / 100, category, note, occurred_on: input.date, ...rowId(input.clientId) });
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("খাতায় লেখা গেল না। আপনি কি এখনো খাতার সদস্য?", "Couldn't write it. Are you still in this ledger?") };
  }
  refresh();
  return { ok: true, message: t("যৌথ খাতায় লেখা হলো", "Written in the shared ledger") };
}

export async function deleteLedgerEntry(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  // RLS lets only whoever wrote it delete it.
  const { error } = await supabase.from("ledger_entries").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("মুছে ফেলা হয়েছে", "Deleted") };
}

/** Leaves a ledger (a member), or takes someone out of it (its owner). */
export async function removeMember(ledger: string, user: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(ledger) || !UUID.test(user)) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  // Counted rather than read back: once out, the row can no longer be read.
  const { count, error } = await supabase.from("ledger_members").delete({ count: "exact" }).eq("ledger_id", ledger).eq("user_id", user);
  if (error || !count) return { ok: false, message: t("করা গেল না। খাতার মালিক নিজে বের হতে পারেন না: খাতাটা মুছতে হয়।", "Couldn't do that. An owner can't leave: delete the ledger instead.") };
  refresh();
  return { ok: true, message: t("সরানো হলো", "Removed") };
}

/** Deletes a ledger and everything in it: its owner only. */
export async function deleteLedger(ledger: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(ledger)) return { ok: false, message: t("খাতাটি পাওয়া যায়নি।", "Ledger not found.") };
  const supabase = await createClient();
  const { count, error } = await supabase.from("ledgers").delete({ count: "exact" }).eq("id", ledger);
  if (error || !count) return { ok: false, message: t("শুধু খাতার মালিক খাতা মুছতে পারেন।", "Only the ledger's owner can delete it.") };
  refresh();
  return { ok: true, message: t("খাতা মুছে ফেলা হয়েছে", "Ledger deleted") };
}
