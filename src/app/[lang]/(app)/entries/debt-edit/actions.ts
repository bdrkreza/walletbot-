"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseAmountInput } from "@/lib/budget";
import { isDate } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingColumn } from "@/lib/queries";
import { isWallet } from "@/lib/wallets";

export interface DebtEditState {
  message: string;
  /** Saved, and the form stays where it is (it was open in a sheet over the dues). */
  ok?: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (f: FormData, key: string) => {
  const v = f.get(key);
  return typeof v === "string" ? v : "";
};

export async function updateDebt(
  _prev: DebtEditState,
  formData: FormData,
): Promise<DebtEditState> {
  const t = await actionT();
  const id = text(formData, "id");
  const direction = text(formData, "direction");
  const person = text(formData, "person").trim().slice(0, 60);
  const note = text(formData, "note").trim().slice(0, 100);
  const date = text(formData, "date");
  const dueOn = text(formData, "dueOn");
  const wallet = text(formData, "wallet");
  const amount = parseAmountInput(text(formData, "amount"));

  if (!UUID.test(id)) return { message: t("এন্ট্রিটি পাওয়া যায়নি।", "Entry not found.") };
  if (direction !== "lent" && direction !== "borrowed") {
    return { message: t("ধার দিয়েছেন না নিয়েছেন, বেছে নিন।", "Choose lent or borrowed.") };
  }
  if (!person) return { message: t("কার সাথে ধার, নামটি লিখুন।", "Enter the person's name.") };
  if (amount === null || Number.isNaN(amount) || amount < 0.005 || amount >= 1e9) {
    return { message: t("টাকার অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।", "Enter a valid amount, numbers only.") };
  }
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  if (!validDate) return { message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  if (dueOn && !isDate(dueOn)) return { message: t("ফেরতের তারিখটি ঠিক নয়।", "Enter a valid pay-back date.") };

  const supabase = await createClient();
  // RLS limits this to the signed-in user's own rows; .select() lets us detect "no such row".
  const row = { direction, person, amount, note, occurred_on: date };
  const update = (values: Record<string, unknown>) => supabase.from("debts").update(values).eq("id", id).select("id");
  let { data, error } = await update({ ...row, due_on: dueOn || null, wallet: isWallet(wallet) ? wallet : null });
  // A later column's migration has not run yet: save without the columns it adds.
  if (missingColumn(error, "wallet")) ({ data, error } = await update({ ...row, due_on: dueOn || null }));
  if (missingColumn(error, "due_on")) ({ data, error } = await update(row));

  if (error) return { message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  if (!data || data.length === 0) return { message: t("এন্ট্রিটি পাওয়া যায়নি।", "Entry not found.") };

  // Balances and the header's notices change with a due's wallet: refresh every page.
  revalidatePath("/[lang]", "layout");
  // From the sheet over the dues there is nowhere to go: the sheet closes on this answer.
  if (text(formData, "stay")) return { message: "", ok: true };
  redirect("/dues");
}
