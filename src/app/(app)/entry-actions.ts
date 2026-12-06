"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, colorFor } from "@/lib/categories";
import { missingWallet } from "@/lib/queries";
import { isWallet } from "@/lib/wallets";

export interface ActionResult {
  ok: boolean;
  message: string;
}

export interface EntryInput {
  /** Set to edit an existing transaction. */
  id?: string;
  mode: "expense" | "income" | "due";
  amount: number;
  date: string;
  note: string;
  category?: string;
  wallet?: string;
  person?: string;
  direction?: "lent" | "borrowed";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FAILED: ActionResult = { ok: false, message: "সেভ হয়নি। আবার চেষ্টা করুন।" };

const validDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/** Every page shows money, so refresh them all. */
const refreshAll = () => revalidatePath("/", "layout");

/** Adds or edits a transaction, or adds a debt, from the "নতুন হিসাব" sheet. */
export async function saveEntry(input: EntryInput): Promise<ActionResult> {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e9) {
    return { ok: false, message: "টাকার অঙ্কটি ঠিক নয়।" };
  }
  if (!validDate(input.date)) return { ok: false, message: "তারিখটি ঠিক নয়।" };
  const note = String(input.note ?? "").trim().slice(0, 100);
  const supabase = await createClient();

  if (input.mode === "due") {
    const direction = input.direction === "borrowed" ? "borrowed" : "lent";
    const person = String(input.person ?? "").trim().slice(0, 60);
    if (!person) return { ok: false, message: "ব্যক্তির নাম দিন।" };
    const { error } = await supabase.from("debts").insert({
      person,
      direction,
      amount,
      note: note || (direction === "lent" ? "ধার দেওয়া হয়েছে" : "ধার নেওয়া হয়েছে"),
      occurred_on: input.date,
    });
    if (error) return FAILED;
    refreshAll();
    return { ok: true, message: "বাকি/পাওনার হিসাব যুক্ত হয়েছে" };
  }

  const kind = input.mode === "income" ? "income" : "expense";
  const allowed: readonly string[] = kind === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const category = String(input.category ?? "");
  if (!allowed.includes(category)) return { ok: false, message: "খাত নির্বাচন করুন।" };
  const wallet = isWallet(input.wallet) ? input.wallet : "cash";

  const { data: cat, error: catError } = await supabase
    .from("categories")
    .upsert({ name: category, kind, color: colorFor(category) }, { onConflict: "user_id,name" })
    .select("id")
    .single();
  if (catError) return FAILED;

  const row = { category_id: cat.id, kind, amount, note: note || category, occurred_on: input.date };

  if (input.id) {
    if (!UUID.test(input.id)) return { ok: false, message: "এন্ট্রিটি পাওয়া যায়নি।" };
    // RLS limits the update to the signed-in user's own rows.
    const update = (values: object) => supabase.from("transactions").update(values).eq("id", input.id!);
    let { error } = await update({ ...row, wallet });
    if (missingWallet(error)) ({ error } = await update(row));
    if (error) return FAILED;
    refreshAll();
    return { ok: true, message: "লেনদেন আপডেট হয়েছে" };
  }

  const insert = (values: object) => supabase.from("transactions").insert(values);
  let { error } = await insert({ ...row, wallet, source: "text" });
  if (missingWallet(error)) ({ error } = await insert({ ...row, source: "text" }));
  if (error) return FAILED;
  refreshAll();
  return { ok: true, message: "নতুন হিসাব সংরক্ষিত হয়েছে" };
}

export async function deleteTx(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, message: "এন্ট্রিটি পাওয়া যায়নি।" };
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) return { ok: false, message: "মোছা যায়নি। আবার চেষ্টা করুন।" };
  refreshAll();
  return { ok: true, message: "হিসাব মুছে ফেলা হয়েছে" };
}

/** Undo of a just-saved voice/chat entry: removes the rows it created. */
export async function undoSaved(ids: { transactions: string[]; debts: string[] }): Promise<ActionResult> {
  const tx = (ids?.transactions ?? []).filter((x) => UUID.test(x));
  const debts = (ids?.debts ?? []).filter((x) => UUID.test(x));
  const supabase = await createClient();
  const results = await Promise.all([
    tx.length ? supabase.from("transactions").delete().in("id", tx) : null,
    debts.length ? supabase.from("debts").delete().in("id", debts) : null,
  ]);
  if (results.some((r) => r?.error)) return { ok: false, message: "ফেরানো যায়নি। আবার চেষ্টা করুন।" };
  refreshAll();
  return { ok: true, message: "এন্ট্রি বাতিল করা হয়েছে" };
}

export async function setDebtSettled(id: string, settled: boolean): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, message: "হিসাবটি পাওয়া যায়নি।" };
  const supabase = await createClient();
  const { error } = await supabase.from("debts").update({ settled }).eq("id", id);
  if (error) return { ok: false, message: "সেভ হয়নি। আবার চেষ্টা করুন।" };
  refreshAll();
  return { ok: true, message: settled ? "হিসাব পরিশোধিত হয়েছে" : "হিসাব আবার চালু হয়েছে" };
}

export async function deleteDebtById(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, message: "হিসাবটি পাওয়া যায়নি।" };
  const supabase = await createClient();
  const { error } = await supabase.from("debts").delete().eq("id", id);
  if (error) return { ok: false, message: "মোছা যায়নি। আবার চেষ্টা করুন।" };
  refreshAll();
  return { ok: true, message: "হিসাব মুছে ফেলা হয়েছে" };
}
