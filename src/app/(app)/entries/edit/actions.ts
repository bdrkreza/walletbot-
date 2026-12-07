"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, colorFor } from "@/lib/categories";
import { parseAmountInput } from "@/lib/budget";
import { writeTx } from "@/lib/queries";

export interface EditState {
  message: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (f: FormData, key: string) => {
  const v = f.get(key);
  return typeof v === "string" ? v : "";
};

export async function updateTransaction(
  _prev: EditState,
  formData: FormData,
): Promise<EditState> {
  const id = text(formData, "id");
  const kind = text(formData, "kind");
  const category = text(formData, "category").trim();
  const date = text(formData, "date");
  const note = text(formData, "note").trim().slice(0, 100);
  const amount = parseAmountInput(text(formData, "amount"));

  if (!UUID.test(id)) return { message: "এন্ট্রিটি পাওয়া যায়নি।" };
  if (kind !== "expense" && kind !== "income") return { message: "খরচ না আয়, বেছে নিন।" };
  if (amount === null || Number.isNaN(amount) || amount <= 0 || amount >= 1e9) {
    return { message: "টাকার অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।" };
  }
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  if (!validDate) return { message: "তারিখটি ঠিক নয়।" };

  const supabase = await createClient();

  // RLS limits this read (and the update below) to the signed-in user's own rows.
  const { data: existing } = await supabase
    .from("transactions")
    .select("kind, categories(name)")
    .eq("id", id)
    .maybeSingle();
  if (!existing) return { message: "এন্ট্রিটি পাওয়া যায়নি।" };

  const originalName =
    (existing.categories as unknown as { name: string } | null)?.name ?? null;
  const unchanged = category === originalName && kind === existing.kind;

  let categoryId: string | undefined;
  if (!unchanged) {
    const allowed: readonly string[] =
      kind === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    if (!allowed.includes(category)) return { message: "ক্যাটাগরি বেছে নিন।" };

    const { data: cat, error } = await supabase
      .from("categories")
      .upsert({ name: category, kind, color: colorFor(category) }, { onConflict: "user_id,name" })
      .select("id")
      .single();
    if (error) return { message: "সেভ হয়নি। আবার চেষ্টা করুন।" };
    categoryId = cat.id as string;
  }

  // A new category's types differ from the old one's, so its type is cleared.
  const { error } = await writeTx(
    {
      kind,
      amount,
      note,
      occurred_on: date,
      ...(categoryId ? { category_id: categoryId, subcategory: null } : {}),
    },
    (v) => supabase.from("transactions").update(v).eq("id", id),
  );
  if (error) return { message: "সেভ হয়নি। আবার চেষ্টা করুন।" };

  revalidatePath("/entries");
  revalidatePath("/dashboard");
  revalidatePath("/budget");
  redirect(`/?m=${date.slice(0, 7)}`);
}
