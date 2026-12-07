/*
 * The category catalog: groups of categories, each with its types (sub-categories).
 *
 * Category names are stored in the database (categories.name), so renaming one here
 * orphans the rows that already use it. Types are stored by id (transactions.subcategory),
 * so their names can change freely but their ids cannot.
 */

export type Kind = "expense" | "income";

export interface SubCategory {
  id: string;
  name: string;
  /** English and Banglish words for search, space separated. */
  en: string;
}

export interface CategoryDef {
  name: string;
  slug: string;
  en: string;
  kind: Kind;
  icon: string;
  color: string;
  tile: string;
  subs: SubCategory[];
}

export interface CategoryGroup {
  id: string;
  name: string;
  kind: Kind;
  /** Tailwind class for the group's dot. */
  dot: string;
  categories: CategoryDef[];
}

const sub = (id: string, name: string, en: string): SubCategory => ({ id, name, en });

export const GROUPS: CategoryGroup[] = [
  {
    id: "essentials",
    name: "দরকারি",
    kind: "expense",
    dot: "bg-sky-500",
    categories: [
      {
        name: "বাসা ভাড়া",
        slug: "rent",
        en: "home rent house basa vara",
        kind: "expense",
        icon: "home",
        color: "#7C3AED",
        tile: "bg-violet-50 text-violet-600",
        subs: [
          sub("rent", "বাসা ভাড়া", "rent basa vara"),
          sub("service", "সার্ভিস চার্জ", "service charge maintenance"),
          sub("repair", "মেরামত", "repair fix mistri"),
          sub("furniture", "আসবাব", "furniture"),
        ],
      },
      {
        name: "বিল",
        slug: "bills",
        en: "bills utility",
        kind: "expense",
        icon: "receipt",
        color: "#D97706",
        tile: "bg-amber-50 text-amber-600",
        subs: [
          sub("electricity", "বিদ্যুৎ", "electricity current bill biddut"),
          sub("gas", "গ্যাস", "gas"),
          sub("water", "পানি", "water wasa pani"),
          sub("internet", "ইন্টারনেট", "internet wifi broadband"),
          sub("mobile", "মোবাইল রিচার্জ", "mobile recharge flexiload data"),
          sub("tv", "ডিশ / টিভি", "dish tv cable"),
        ],
      },
      {
        name: "যাতায়াত",
        slug: "transport",
        en: "transport travel jatayat",
        kind: "expense",
        icon: "car",
        color: "#0284C7",
        tile: "bg-sky-50 text-sky-600",
        subs: [
          sub("rickshaw", "রিকশা ও CNG", "rickshaw cng auto"),
          sub("bus", "বাস", "bus"),
          sub("ride", "উবার / পাঠাও", "uber pathao ride share bike"),
          sub("train", "ট্রেন ও লঞ্চ", "train launch metro"),
          sub("fuel", "তেল / জ্বালানি", "fuel petrol octane diesel tel"),
          sub("car", "গাড়ি মেরামত", "car bike repair servicing parking"),
        ],
      },
      {
        name: "চিকিৎসা",
        slug: "health",
        en: "health medical",
        kind: "expense",
        icon: "heart",
        color: "#E11D48",
        tile: "bg-rose-50 text-rose-600",
        subs: [
          sub("doctor", "ডাক্তার", "doctor visit daktar"),
          sub("medicine", "ওষুধ", "medicine pharmacy oshud"),
          sub("test", "টেস্ট", "test lab report"),
          sub("hospital", "হাসপাতাল", "hospital clinic"),
        ],
      },
      {
        name: "শিক্ষা",
        slug: "education",
        en: "education study",
        kind: "expense",
        icon: "school",
        color: "#4F46E5",
        tile: "bg-indigo-50 text-indigo-600",
        subs: [
          sub("fee", "স্কুল / কলেজ ফি", "school college tuition fee"),
          sub("coaching", "প্রাইভেট / কোচিং", "private coaching tutor"),
          sub("books", "বই-খাতা", "books stationery khata"),
          sub("course", "কোর্স", "course online class"),
        ],
      },
      {
        name: "পরিবার",
        slug: "family",
        en: "family childcare parents",
        kind: "expense",
        icon: "users",
        color: "#0D9488",
        tile: "bg-teal-50 text-teal-600",
        subs: [
          sub("child", "সন্তান", "child baby kids diaper"),
          sub("parents", "বাবা-মা", "parents baba ma"),
          sub("helper", "কাজের লোক", "maid helper bua"),
          sub("relatives", "আত্মীয়স্বজন", "relatives"),
        ],
      },
    ],
  },
  {
    id: "food",
    name: "খাবার-দাবার",
    kind: "expense",
    dot: "bg-orange-500",
    categories: [
      {
        name: "বাজার",
        slug: "groceries",
        en: "bazar grocery market",
        kind: "expense",
        icon: "basket",
        color: "#16A34A",
        tile: "bg-emerald-50 text-emerald-600",
        subs: [
          sub("staples", "চাল-ডাল", "rice lentil chal dal"),
          sub("fish-meat", "মাছ-মাংস", "fish meat chicken beef mach mangsho"),
          sub("vegetables", "সবজি-ফল", "vegetables fruit sobji"),
          sub("grocery", "মুদি", "grocery oil salt sugar mudi"),
          sub("dairy", "দুধ-ডিম", "milk egg dudh dim"),
        ],
      },
      {
        name: "খাবার",
        slug: "food",
        en: "food eating khabar",
        kind: "expense",
        icon: "utensils",
        color: "#F29F4B",
        tile: "bg-orange-50 text-orange-600",
        subs: [
          sub("breakfast", "নাস্তা", "breakfast nasta snacks"),
          sub("lunch", "দুপুরের খাবার", "lunch"),
          sub("dinner", "রাতের খাবার", "dinner"),
          sub("restaurant", "রেস্টুরেন্ট", "restaurant hotel dine"),
          sub("tea", "চা-কফি", "tea coffee cha"),
          sub("delivery", "ফুড ডেলিভারি", "foodpanda delivery order"),
        ],
      },
    ],
  },
  {
    id: "lifestyle",
    name: "জীবনযাপন",
    kind: "expense",
    dot: "bg-violet-500",
    categories: [
      {
        name: "কেনাকাটা",
        slug: "shopping",
        en: "shopping kenakata",
        kind: "expense",
        icon: "bag",
        color: "#EA580C",
        tile: "bg-orange-50 text-orange-600",
        subs: [
          sub("clothes", "পোশাক", "clothes dress shirt kapor"),
          sub("shoes", "জুতা", "shoes juta"),
          sub("electronics", "ইলেকট্রনিক্স", "electronics gadget phone"),
          sub("household", "ঘরের জিনিস", "household home items"),
        ],
      },
      {
        name: "বিনোদন",
        slug: "entertainment",
        en: "entertainment fun",
        kind: "expense",
        icon: "film",
        color: "#CA8A04",
        tile: "bg-yellow-50 text-yellow-700",
        subs: [
          sub("movie", "সিনেমা", "movie cinema"),
          sub("trip", "ঘোরাঘুরি", "travel tour trip"),
          sub("subscription", "সাবস্ক্রিপশন", "subscription netflix spotify"),
          sub("sports", "খেলাধুলা", "sports game"),
        ],
      },
      {
        name: "ব্যক্তিগত যত্ন",
        slug: "personal-care",
        en: "personal care beauty",
        kind: "expense",
        icon: "sparkles",
        color: "#C026D3",
        tile: "bg-fuchsia-50 text-fuchsia-600",
        subs: [
          sub("salon", "সেলুন / পার্লার", "salon parlour haircut"),
          sub("cosmetics", "প্রসাধনী", "cosmetics skincare"),
          sub("gym", "জিম", "gym fitness"),
        ],
      },
    ],
  },
  {
    id: "other",
    name: "অন্যান্য",
    kind: "expense",
    dot: "bg-slate-400",
    categories: [
      {
        name: "দান-সদকা",
        slug: "charity",
        en: "charity donation",
        kind: "expense",
        icon: "hand-heart",
        color: "#65A30D",
        tile: "bg-lime-50 text-lime-700",
        subs: [
          sub("donation", "দান", "donation charity"),
          sub("zakat", "জাকাত", "zakat"),
          sub("mosque", "মসজিদ / মাদ্রাসা", "mosque madrasa"),
        ],
      },
      {
        name: "অন্যান্য",
        slug: "other",
        en: "other misc",
        kind: "expense",
        icon: "layers",
        color: "#64748B",
        tile: "bg-slate-100 text-slate-600",
        subs: [
          sub("gift", "উপহার দেওয়া", "gift give"),
          sub("fee", "ফি / জরিমানা", "fee fine charge"),
          sub("misc", "বিবিধ", "misc"),
        ],
      },
    ],
  },
  {
    id: "earnings",
    name: "নিয়মিত আয়",
    kind: "income",
    dot: "bg-emerald-500",
    categories: [
      {
        name: "বেতন",
        slug: "salary",
        en: "salary job",
        kind: "income",
        icon: "briefcase",
        color: "#059669",
        tile: "bg-teal-50 text-teal-600",
        subs: [
          sub("monthly", "মাসিক বেতন", "monthly salary"),
          sub("bonus", "বোনাস", "bonus"),
          sub("overtime", "ওভারটাইম", "overtime"),
        ],
      },
      {
        name: "ব্যবসা",
        slug: "business",
        en: "business",
        kind: "income",
        icon: "store",
        color: "#0E7490",
        tile: "bg-cyan-50 text-cyan-700",
        subs: [
          sub("sales", "বিক্রি", "sales sell bikri"),
          sub("freelance", "ফ্রিল্যান্সিং", "freelance upwork fiverr"),
          sub("rent-in", "ভাড়া আদায়", "rent income"),
        ],
      },
    ],
  },
  {
    id: "extra",
    name: "অন্যান্য আয়",
    kind: "income",
    dot: "bg-pink-500",
    categories: [
      {
        name: "উপহার",
        slug: "gifts",
        en: "gift received",
        kind: "income",
        icon: "gift",
        color: "#DB2777",
        tile: "bg-pink-50 text-pink-600",
        subs: [
          sub("family", "পরিবার থেকে", "family"),
          sub("salami", "ঈদ সালামি", "eid salami"),
        ],
      },
      {
        name: "অন্যান্য আয়",
        slug: "other-income",
        en: "other income",
        kind: "income",
        icon: "coins",
        color: "#12805A",
        tile: "bg-emerald-50 text-emerald-600",
        subs: [
          sub("profit", "সুদ / মুনাফা", "interest profit bank"),
          sub("refund", "ফেরত", "refund cashback"),
          sub("misc", "বিবিধ", "misc"),
        ],
      },
    ],
  },
];

export const ALL_CATEGORIES: CategoryDef[] = GROUPS.flatMap((g) => g.categories);
const BY_NAME = new Map(ALL_CATEGORIES.map((c) => [c.name, c]));
const GROUP_OF = new Map(GROUPS.flatMap((g) => g.categories.map((c) => [c.name, g] as const)));

export const groupsFor = (kind: Kind) => GROUPS.filter((g) => g.kind === kind);
export const categoryDef = (name: string) => BY_NAME.get(name) ?? null;
export const groupOf = (name: string) => GROUP_OF.get(name) ?? null;

export const EXPENSE_CATEGORIES: readonly string[] = ALL_CATEGORIES.filter((c) => c.kind === "expense").map((c) => c.name);
export const INCOME_CATEGORIES: readonly string[] = ALL_CATEGORIES.filter((c) => c.kind === "income").map((c) => c.name);

export const colorFor = (name: string) => BY_NAME.get(name)?.color ?? "#64748B";

/** Icon name (see components/CatIcon) and Tailwind tile classes per category. */
export interface CategoryStyle {
  icon: string;
  tile: string;
  short: string;
}

export function styleFor(name: string): CategoryStyle {
  const c = BY_NAME.get(name) ?? BY_NAME.get("অন্যান্য")!;
  return { icon: c.icon, tile: c.tile, short: BY_NAME.has(name) ? c.name : name };
}

export const subsOf = (name: string) => BY_NAME.get(name)?.subs ?? [];

/** The type's id when the category has it, otherwise null. */
export const validSub = (category: string, id: unknown) =>
  typeof id === "string" && subsOf(category).some((s) => s.id === id) ? id : null;

export const subName = (category: string, id: string | null | undefined) =>
  (id && subsOf(category).find((s) => s.id === id)?.name) || null;

/** "যাতায়াত › রিকশা ও CNG", or just the category when no type is set. */
export const categoryLabel = (category: string, sub?: string | null) => {
  const s = subName(category, sub);
  return s ? `${category} › ${s}` : category;
};

/** URL slugs, so category pages have plain ASCII paths (/categories/food). */
export const slugFor = (name: string) => BY_NAME.get(name)?.slug ?? "other";
export const CATEGORY_SLUGS = ALL_CATEGORIES.map((c) => c.slug);

/** The category name for a slug, or null when no category has it. */
export const categoryBySlug = (slug: string) => ALL_CATEGORIES.find((c) => c.slug === slug)?.name ?? null;

export const kindOf = (name: string): Kind => BY_NAME.get(name)?.kind ?? "expense";

export interface SearchHit {
  category: CategoryDef;
  sub: SubCategory | null;
}

/** Categories and types whose Bangla name or English words contain the query. */
export function searchCategories(query: string, kind: Kind): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const has = (...texts: string[]) => texts.some((t) => t.toLowerCase().includes(q));
  const hits: SearchHit[] = [];
  for (const c of ALL_CATEGORIES) {
    if (c.kind !== kind) continue;
    if (has(c.name, c.en)) hits.push({ category: c, sub: null });
    for (const s of c.subs) if (has(s.name, s.en)) hits.push({ category: c, sub: s });
  }
  return hits;
}
