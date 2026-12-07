export const EXPENSE_CATEGORIES = [
  "খাবার",
  "বাজার",
  "যাতায়াত",
  "বিল",
  "বাসা ভাড়া",
  "চিকিৎসা",
  "শিক্ষা",
  "কেনাকাটা",
  "বিনোদন",
  "অন্যান্য",
] as const;

export const INCOME_CATEGORIES = ["বেতন", "ব্যবসা", "উপহার", "অন্যান্য আয়"] as const;

export const CATEGORY_COLORS: Record<string, string> = {
  খাবার: "#F29F4B",
  বাজার: "#16A34A",
  যাতায়াত: "#0284C7",
  বিল: "#D97706",
  "বাসা ভাড়া": "#7C3AED",
  চিকিৎসা: "#E11D48",
  শিক্ষা: "#4F46E5",
  কেনাকাটা: "#EA580C",
  বিনোদন: "#CA8A04",
  অন্যান্য: "#64748B",
  বেতন: "#059669",
  ব্যবসা: "#0E7490",
  উপহার: "#DB2777",
  "অন্যান্য আয়": "#12805A",
};

export const colorFor = (name: string) => CATEGORY_COLORS[name] ?? "#64748B";

/** Icon name (see components/CatIcon) and Tailwind tile classes per category. */
export interface CategoryStyle {
  icon: string;
  tile: string;
  short: string;
}

const STYLES: Record<string, CategoryStyle> = {
  খাবার: { icon: "utensils", tile: "bg-orange-50 text-orange-600", short: "খাবার" },
  বাজার: { icon: "basket", tile: "bg-emerald-50 text-emerald-600", short: "বাজার" },
  যাতায়াত: { icon: "car", tile: "bg-sky-50 text-sky-600", short: "যাতায়াত" },
  বিল: { icon: "receipt", tile: "bg-amber-50 text-amber-600", short: "বিল" },
  "বাসা ভাড়া": { icon: "home", tile: "bg-violet-50 text-violet-600", short: "বাসা ভাড়া" },
  চিকিৎসা: { icon: "heart", tile: "bg-rose-50 text-rose-600", short: "চিকিৎসা" },
  শিক্ষা: { icon: "school", tile: "bg-indigo-50 text-indigo-600", short: "শিক্ষা" },
  কেনাকাটা: { icon: "bag", tile: "bg-orange-50 text-orange-600", short: "কেনাকাটা" },
  বিনোদন: { icon: "film", tile: "bg-yellow-50 text-yellow-700", short: "বিনোদন" },
  অন্যান্য: { icon: "layers", tile: "bg-slate-100 text-slate-600", short: "অন্যান্য" },
  বেতন: { icon: "briefcase", tile: "bg-teal-50 text-teal-600", short: "বেতন" },
  ব্যবসা: { icon: "store", tile: "bg-cyan-50 text-cyan-700", short: "ব্যবসা" },
  উপহার: { icon: "gift", tile: "bg-pink-50 text-pink-600", short: "উপহার" },
  "অন্যান্য আয়": { icon: "coins", tile: "bg-emerald-50 text-emerald-600", short: "অন্যান্য আয়" },
};

export const styleFor = (name: string): CategoryStyle =>
  STYLES[name] ?? { ...STYLES["অন্যান্য"], short: name };

/** URL slugs, so category pages have plain ASCII paths (/categories/food). */
const SLUGS: Record<string, string> = {
  খাবার: "food",
  বাজার: "groceries",
  যাতায়াত: "transport",
  বিল: "bills",
  "বাসা ভাড়া": "rent",
  চিকিৎসা: "health",
  শিক্ষা: "education",
  কেনাকাটা: "shopping",
  বিনোদন: "entertainment",
  অন্যান্য: "other",
  বেতন: "salary",
  ব্যবসা: "business",
  উপহার: "gifts",
  "অন্যান্য আয়": "other-income",
};

export const slugFor = (name: string) => SLUGS[name] ?? "other";

export const CATEGORY_SLUGS = Object.values(SLUGS);

/** The category name for a slug, or null when no category has it. */
export function categoryBySlug(slug: string): string | null {
  for (const [name, s] of Object.entries(SLUGS)) if (s === slug) return name;
  return null;
}

export const kindOf = (name: string): "expense" | "income" =>
  (INCOME_CATEGORIES as readonly string[]).includes(name) ? "income" : "expense";
