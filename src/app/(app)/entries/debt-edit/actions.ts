"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseAmountInput } from "@/lib/budget";

export interface DebtEditState {
  message: string;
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
  const id = text(formData, "id");
  const direction = text(formData, "direction");
  const person = text(formData, "person").trim().slice(0, 60);
  const note = text(formData, "note").trim().slice(0, 100);
  const date = text(formData, "date");
  const amount = parseAmountInput(text(formData, "amount"));

  if (!UUID.test(id)) return { message: "এন্ট্রিটি পাওয়া যায়নি।" };
  if (direction !== "lent" && direction !== "borrowed") {
    return { message: "ধার দিয়েছেন না নিয়েছেন, বেছে নিন।" };
  }
  if (!person) return { message: "কার সাথে ধার, নামটি লিখুন।" };
  if (amount === null || Number.isNaN(amount) || amount <= 0 || amount >= 1e9) {
    return { message: "টাকার অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।" };
  }
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  if (!validDate) return { message: "তারিখটি ঠিক নয়।" };

  const supabase = await createClient();
  // RLS limits this to the signed-in user's own rows; .select() lets us detect "no such row".
  const { data, error } = await supabase
    .from("debts")
    .update({ direction, person, amount, note, occurred_on: date })
    .eq("id", id)
    .select("id");

  if (error) return { message: "সেভ হয়নি। আবার চেষ্টা করুন।" };
  if (!data || data.length === 0) return { message: "এন্ট্রিটি পাওয়া যায়নি।" };

  revalidatePath("/entries");
  revalidatePath("/dashboard");
  redirect(`/entries?m=${date.slice(0, 7)}`);
}
