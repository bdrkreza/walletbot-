"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/custom-categories";
import { actionT } from "@/lib/i18n-action";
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
  const t = await actionT();
  const id = text(formData, "id");
  const kind = text(formData, "kind");
  const category = text(formData, "category").trim();
  const date = text(formData, "date");
  const note = text(formData, "note").trim().slice(0, 100);
  const amount = parseAmountInput(text(formData, "amount"));

  if (!UUID.test(id)) return { message: t("এন্ট্রিটি পাওয়া যায়নি।", "Entry not found.") };
  if (kind !== "expense" && kind !== "income") return { message: t("খরচ না আয়, বেছে নিন।", "Choose expense or income.") };
  if (amount === null || Number.isNaN(amount) || amount < 0.005 || amount >= 1e9) {
    return { message: t("টাকার অঙ্কটি ঠিক নয়। শুধু সংখ্যা লিখুন।", "Enter a valid amount, numbers only.") };
  }
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  if (!validDate) return { message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };

  const supabase = await createClient();

  // RLS limits this read (and the update below) to the signed-in user's own rows.
  const { data: existing } = await supabase
    .from("transactions")
    .select("kind, categories(name)")
    .eq("id", id)
    .maybeSingle();
  if (!existing) return { message: t("এন্ট্রিটি পাওয়া যায়নি।", "Entry not found.") };

  const originalName =
    (existing.categories as unknown as { name: string } | null)?.name ?? null;
  const unchanged = category === originalName && kind === existing.kind;

  let categoryId: string | undefined;
  if (!unchanged) {
    const catalog = await getCatalog();
    if (!catalog.names(kind).includes(category)) return { message: t("ক্যাটাগরি বেছে নিন।", "Choose a category.") };

    const { data: cat, error } = await supabase
      .from("categories")
      .upsert({ name: category, kind, color: catalog.colorFor(category) }, { onConflict: "user_id,name" })
      .select("id")
      .single();
    if (error) return { message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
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
  if (error) return { message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };

  revalidatePath("/[lang]", "page");
  revalidatePath("/[lang]/dashboard", "page");
  revalidatePath("/[lang]/budget", "page");
  redirect(`/?m=${date.slice(0, 7)}`);
}
