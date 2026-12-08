"use server";

import { revalidatePath } from "next/cache";
import {
  CUSTOM_COLORS,
  CUSTOM_ICONS,
  GROUPS,
  NAME_MAX,
  SUBS_MAX,
  isBuiltIn,
  nameIn,
  type CustomCategory,
  type Kind,
} from "@/lib/categories";
import { getCatalog } from "@/lib/custom-categories";
import { actionLang, actionT } from "@/lib/i18n-action";
import { tFor, type T } from "@/lib/i18n";
import { missingColumn, writeTx } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export interface CategoryInput {
  name: string;
  kind: Kind;
  icon: string;
  color: string;
  group: string;
  /** Type names, in order. */
  subs: string[];
}

export type CategoryResult =
  | { ok: true; message: string; category: CustomCategory }
  | { ok: false; message: string };

export type DeleteResult = { ok: boolean; message: string };

const NEED_SQL = (t: T) =>
  t("নিজের খাতের জন্য ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Custom categories need a database update: run npm run db:migrate.");
const SUB_MAX = 24;
const COLS = "id, name, kind, color, icon, group_id, subs";

type Row = { id: string; name: string; kind: Kind; color: string; icon: string; group_id: string; subs: CustomCategory["subs"] };
const toCategory = (r: Row): CustomCategory => ({
  id: r.id,
  name: r.name,
  kind: r.kind,
  color: r.color,
  icon: r.icon,
  group: r.group_id,
  subs: r.subs ?? [],
});

/** Checks the form; returns the cleaned values or what to fix. */
function clean(input: CategoryInput, t: T): { ok: true; value: CategoryInput } | { ok: false; message: string } {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, message: t("খাতের নাম দিন।", "Enter a category name.") };
  if (name.length > NAME_MAX) return { ok: false, message: t(`নাম ${NAME_MAX} অক্ষরের মধ্যে রাখুন।`, `Keep the name under ${NAME_MAX} characters.`) };
  if (input.kind !== "expense" && input.kind !== "income") return { ok: false, message: t("ব্যয় না আয়, বেছে নিন।", "Choose expense or income.") };
  if (!(CUSTOM_ICONS as readonly string[]).includes(input.icon)) return { ok: false, message: t("একটি আইকন বেছে নিন।", "Choose an icon.") };
  if (!CUSTOM_COLORS.some((c) => c.color === input.color)) return { ok: false, message: t("একটি রং বেছে নিন।", "Choose a colour.") };
  if (!GROUPS.some((g) => g.id === input.group && g.kind === input.kind)) return { ok: false, message: t("একটি গ্রুপ বেছে নিন।", "Choose a group.") };

  const subs = [...new Set(input.subs.map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean))];
  if (subs.length > SUBS_MAX) return { ok: false, message: t(`ধরন ${SUBS_MAX}টির বেশি দেওয়া যায় না।`, `You can add up to ${SUBS_MAX} types.`) };
  if (subs.some((s) => s.length > SUB_MAX)) return { ok: false, message: t(`ধরনের নাম ${SUB_MAX} অক্ষরের মধ্যে রাখুন।`, `Keep type names under ${SUB_MAX} characters.`) };
  return { ok: true, value: { ...input, name, subs } };
}

/** Type names to stored types, keeping the ids of types that already exist. */
function subsWithIds(names: string[], before: CustomCategory["subs"] = []) {
  let next = before.reduce((m, s) => Math.max(m, Number(s.id.replace(/\D/g, "")) || 0), 0);
  return names.map((name) => before.find((s) => s.name === name) ?? { id: `t${++next}`, name });
}

async function nameTaken(name: string, exceptId?: string) {
  if (isBuiltIn(name)) return true;
  const catalog = await getCatalog();
  return catalog.custom.some((c) => c.name === name && c.id !== exceptId);
}

/** Makes one of the user's own categories. */
export async function createCategory(input: CategoryInput): Promise<CategoryResult> {
  const t = await actionT();
  const checked = clean(input, t);
  if (!checked.ok) return checked;
  const v = checked.value;
  if (await nameTaken(v.name)) return { ok: false, message: t(`"${v.name}" নামে খাত আগেই আছে।`, `A category named "${v.name}" already exists.`) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .insert({ name: v.name, kind: v.kind, color: v.color, icon: v.icon, group_id: v.group, subs: subsWithIds(v.subs), custom: true })
    .select(COLS)
    .single();

  if (error) {
    if (missingColumn(error, "custom") || missingColumn(error, "icon")) return { ok: false, message: NEED_SQL(t) };
    if (error.code === "23505") return { ok: false, message: t(`"${v.name}" নামে খাত আগেই আছে।`, `A category named "${v.name}" already exists.`) };
    return { ok: false, message: t("খাত তৈরি হয়নি। আবার চেষ্টা করুন।", "Couldn't create the category. Please try again.") };
  }

  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t(`"${v.name}" খাত তৈরি হয়েছে।`, `Category "${v.name}" created.`), category: toCategory(data as Row) };
}

/** Changes one of the user's own categories; its transactions and budget stay with it. */
export async function updateCategory(id: string, input: CategoryInput): Promise<CategoryResult> {
  const t = await actionT();
  const checked = clean(input, t);
  if (!checked.ok) return checked;
  const v = checked.value;

  const before = (await getCatalog()).custom.find((c) => c.id === id);
  if (!before) return { ok: false, message: t("খাতটি পাওয়া যায়নি।", "Category not found.") };
  if (before.kind !== v.kind) return { ok: false, message: t("খাতের ধরন (ব্যয়/আয়) বদলানো যায় না।", "A category can't switch between expense and income.") };
  if (await nameTaken(v.name, id)) return { ok: false, message: t(`"${v.name}" নামে খাত আগেই আছে।`, `A category named "${v.name}" already exists.`) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .update({ name: v.name, color: v.color, icon: v.icon, group_id: v.group, subs: subsWithIds(v.subs, before.subs) })
    .eq("id", id)
    .eq("custom", true)
    .select(COLS)
    .single();

  if (error) {
    if (error.code === "23505") return { ok: false, message: t(`"${v.name}" নামে খাত আগেই আছে।`, `A category named "${v.name}" already exists.`) };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }

  // Types that were removed leave their transactions without a type.
  const kept = new Set((data as Row).subs.map((s) => s.id));
  const gone = before.subs.filter((s) => !kept.has(s.id)).map((s) => s.id);
  if (gone.length) {
    await supabase.from("transactions").update({ subcategory: null }).eq("category_id", id).in("subcategory", gone);
  }

  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t("খাত সেভ হয়েছে।", "Category saved."), category: toCategory(data as Row) };
}

/** Deletes one of the user's own categories, moving its transactions to another category first. */
export async function deleteCategory(id: string, moveTo: string): Promise<DeleteResult> {
  const lang = await actionLang();
  const t = tFor(lang);
  const catalog = await getCatalog();
  const doomed = catalog.custom.find((c) => c.id === id);
  if (!doomed) return { ok: false, message: t("খাতটি পাওয়া যায়নি।", "Category not found.") };
  const target = catalog.categoryDef(moveTo);
  if (!target || target.kind !== doomed.kind || target.name === doomed.name) {
    return { ok: false, message: t("হিসাবগুলো রাখার জন্য অন্য একটি খাত বেছে নিন।", "Choose another category to move the entries to.") };
  }

  const supabase = await createClient();
  // The target's row may not exist yet: the app makes rows for its own categories on first use.
  const { data: row, error: rowError } = await supabase
    .from("categories")
    .upsert({ name: target.name, kind: target.kind, color: target.color }, { onConflict: "user_id,name" })
    .select("id")
    .single();
  if (rowError || !row) return { ok: false, message: t("মোছা হয়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };

  const { error: moveError } = await writeTx({ category_id: row.id, subcategory: null }, (v) =>
    supabase.from("transactions").update(v).eq("category_id", id),
  );
  if (moveError) return { ok: false, message: t("হিসাবগুলো সরানো যায়নি, তাই খাত মোছা হয়নি।", "Couldn't move the entries, so the category wasn't deleted.") };

  const { error } = await supabase.from("categories").delete().eq("id", id).eq("custom", true);
  if (error) return { ok: false, message: t("মোছা হয়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };

  revalidatePath("/[lang]", "layout");
  return {
    ok: true,
    message: t(
      `"${doomed.name}" মোছা হয়েছে, হিসাবগুলো "${target.name}" খাতে গেছে।`,
      `Deleted "${doomed.name}". Its entries moved to "${nameIn(target.name, lang)}".`,
    ),
  };
}
