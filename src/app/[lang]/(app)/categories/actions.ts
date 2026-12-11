"use server";

import { revalidatePath } from "next/cache";
import {
  BASE_CATALOG,
  CUSTOM_COLORS,
  CUSTOM_ICONS,
  FALLBACK_CATEGORIES,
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
  // A server action can be called with anything: check the shapes before using them.
  if (!input || typeof input.name !== "string" || !Array.isArray(input.subs) || input.subs.some((s) => typeof s !== "string")) {
    return { ok: false, message: t("তথ্যগুলো ঠিক নয়।", "That isn't valid.") };
  }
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

export type TypeResult =
  /** category is the stored row to put in the catalog; absent when nothing changed. */
  | { ok: true; message: string; sub: string; category?: CustomCategory }
  | { ok: false; message: string };

/**
 * Adds a type to a category, the app's own or the user's. Types added to the app's
 * categories are kept on that category's row and look no different from its own.
 */
export async function addType(categoryName: string, typeName: string): Promise<TypeResult> {
  const t = await actionT();
  const name = String(typeName ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, message: t("ধরনের নাম দিন।", "Enter a type name.") };
  if (name.length > SUB_MAX) return { ok: false, message: t(`ধরনের নাম ${SUB_MAX} অক্ষরের মধ্যে রাখুন।`, `Keep type names under ${SUB_MAX} characters.`) };

  const catalog = await getCatalog();
  const def = catalog.categoryDef(String(categoryName ?? ""));
  if (!def) return { ok: false, message: t("খাতটি পাওয়া যায়নি।", "Category not found.") };

  const same = def.subs.find((s) => s.name.toLowerCase() === name.toLowerCase() || nameIn(s.name, "en").toLowerCase() === name.toLowerCase());
  const supabase = await createClient();
  const { data: found, error: findError } = await supabase.from("categories").select(COLS).eq("name", def.name).maybeSingle();
  if (findError) {
    if (missingColumn(findError, "subs") || missingColumn(findError, "icon")) return { ok: false, message: NEED_SQL(t) };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  const row = found as Row | null;
  const stored = row?.subs ?? [];
  const asCategory = (r: Row): CustomCategory => ({ ...toCategory(r), icon: r.icon ?? def.icon, group: r.group_id ?? "" });

  if (same) return { ok: true, message: t("ধরনটি আগেই আছে।", "That type is already there."), sub: same.id };
  if (stored.length >= SUBS_MAX) return { ok: false, message: t(`এই খাতে আর ধরন যোগ করা যাবে না।`, `This category can't take more types.`) };

  // The app's types have word ids; added ones are numbered so they never clash.
  const prefix = def.customId ? "t" : "u";
  const last = stored.reduce((m, s) => (s.id.startsWith(prefix) ? Math.max(m, Number(s.id.slice(prefix.length)) || 0) : m), 0);
  const sub = { id: `${prefix}${last + 1}`, name };
  const subs = [...stored, sub];

  const { data, error } = row
    ? await supabase.from("categories").update({ subs }).eq("id", row.id).select(COLS).single()
    : await supabase.from("categories").insert({ name: def.name, kind: def.kind, color: def.color, subs }).select(COLS).single();
  if (error) {
    if (missingColumn(error, "subs")) return { ok: false, message: NEED_SQL(t) };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }

  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t(`"${name}" ধরন যোগ হয়েছে।`, `Type "${name}" added.`), sub: sub.id, category: asCategory(data as Row) };
}

type TypeChange = { ok: true; message: string; category: CustomCategory } | { ok: false; message: string };

/** The category and its stored row (null when the user has none yet), for changing its types. */
async function typeTarget(categoryName: string, id: string, t: T) {
  const catalog = await getCatalog();
  const def = catalog.categoryDef(String(categoryName ?? ""));
  if (!def || !def.subs.some((s) => s.id === id)) return { ok: false as const, message: t("ধরনটি পাওয়া যায়নি।", "Type not found.") };
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").select(COLS).eq("name", def.name).maybeSingle();
  if (error) {
    if (missingColumn(error, "subs") || missingColumn(error, "icon")) return { ok: false as const, message: NEED_SQL(t) };
    return { ok: false as const, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  // A type that comes with the app is changed by a note on the row, never removed from it.
  const appType = !def.customId && !!BASE_CATALOG.categoryDef(def.name)?.subs.some((s) => s.id === id);
  return { ok: true as const, def, row: data as Row | null, appType, supabase };
}

/** Stores a category's new list of types, making its row when it has none. */
async function storeTypes(
  target: Extract<Awaited<ReturnType<typeof typeTarget>>, { ok: true }>,
  subs: CustomCategory["subs"],
  t: T,
): Promise<{ ok: true; row: Row } | { ok: false; message: string }> {
  const { def, row, supabase } = target;
  if (subs.length > SUBS_MAX) return { ok: false, message: t("এই খাতে আর পরিবর্তন রাখা যাবে না।", "This category can't take more changes.") };
  const { data, error } = row
    ? await supabase.from("categories").update({ subs }).eq("id", row.id).select(COLS).single()
    : await supabase.from("categories").insert({ name: def.name, kind: def.kind, color: def.color, subs }).select(COLS).single();
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  return { ok: true, row: data as Row };
}

const rowCategory = (r: Row, icon: string): CustomCategory => ({ ...toCategory(r), icon: r.icon ?? icon, group: r.group_id ?? "" });

/** Gives a type a new name; its entries keep it. */
export async function renameType(categoryName: string, id: string, typeName: string): Promise<TypeChange> {
  const t = await actionT();
  const name = String(typeName ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, message: t("ধরনের নাম দিন।", "Enter a type name.") };
  if (name.length > SUB_MAX) return { ok: false, message: t(`ধরনের নাম ${SUB_MAX} অক্ষরের মধ্যে রাখুন।`, `Keep type names under ${SUB_MAX} characters.`) };
  const target = await typeTarget(categoryName, id, t);
  if (!target.ok) return target;
  if (target.def.subs.some((s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, message: t(`"${name}" নামে ধরন আগেই আছে।`, `A type named "${name}" already exists.`) };
  }

  const stored = target.row?.subs ?? [];
  const subs = stored.some((s) => s.id === id)
    ? stored.map((s) => (s.id === id ? { id, name } : s))
    : [...stored, { id, name }];
  const saved = await storeTypes(target, subs, t);
  if (!saved.ok) return saved;

  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t("ধরনের নাম বদলানো হয়েছে।", "Type renamed."), category: rowCategory(saved.row, target.def.icon) };
}

/** Deletes a type; its entries stay in the category without a type. */
export async function deleteType(categoryName: string, id: string): Promise<TypeChange> {
  const t = await actionT();
  const target = await typeTarget(categoryName, id, t);
  if (!target.ok) return target;

  const stored = target.row?.subs ?? [];
  const old = target.def.subs.find((s) => s.id === id)!;
  const subs = target.appType
    ? [...stored.filter((s) => s.id !== id), { id, name: old.name, hidden: true }]
    : stored.filter((s) => s.id !== id);
  const saved = await storeTypes(target, subs, t);
  if (!saved.ok) return saved;

  await target.supabase.from("transactions").update({ subcategory: null }).eq("category_id", saved.row.id).eq("subcategory", id);

  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t(`"${old.name}" ধরন মুছে ফেলা হয়েছে।`, `Type "${old.name}" deleted.`), category: rowCategory(saved.row, target.def.icon) };
}

/**
 * Hides one of the app's categories from the pickers and lists, or brings it back.
 * Its entries keep their category either way.
 */
export async function setCategoryHidden(name: string, hidden: boolean): Promise<TypeChange> {
  const t = await actionT();
  const catalog = await getCatalog();
  const def = catalog.categoryDef(String(name ?? ""));
  if (!def || def.customId || !isBuiltIn(def.name)) return { ok: false, message: t("খাতটি পাওয়া যায়নি।", "Category not found.") };
  if (hidden && FALLBACK_CATEGORIES.includes(def.name)) {
    return { ok: false, message: t("এই খাতটি লুকানো যায় না।", "This category can't be hidden.") };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .upsert({ name: def.name, kind: def.kind, color: def.color, hidden: !!hidden }, { onConflict: "user_id,name" })
    .select(COLS)
    .single();
  if (error) {
    if (missingColumn(error, "hidden")) {
      return { ok: false, message: t("খাত লুকাতে ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Hiding categories needs a database update: run npm run db:migrate.") };
    }
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }

  revalidatePath("/[lang]", "layout");
  const label = nameIn(def.name, "bn");
  return {
    ok: true,
    message: hidden ? t(`"${label}" খাত লুকানো হয়েছে।`, `"${nameIn(def.name, "en")}" hidden.`) : t(`"${label}" খাত ফিরে এসেছে।`, `"${nameIn(def.name, "en")}" is back.`),
    category: { ...rowCategory(data as Row, def.icon), hidden: !!hidden },
  };
}
