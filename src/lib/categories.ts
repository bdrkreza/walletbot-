/*
 * The category catalog: groups of categories, each with its types (sub-categories).
 *
 * Category names are stored in the database (categories.name), so renaming one here
 * orphans the rows that already use it. Types are stored by id (transactions.subcategory),
 * so their names can change freely but their ids cannot.
 */

import type { Lang } from "./i18n";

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
  /** Tile tint, set only on the user's own categories (they have no Tailwind tile). */
  tint?: string;
  /** The categories row id of a user's own category. */
  customId?: string;
  subs: SubCategory[];
  /**
   * Types that moved to a category of their own. Entries saved with them still show the type,
   * but they are not offered any more (pickers, the AI's list, search).
   */
  old?: SubCategory[];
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
    name: "ঘর ও বিল",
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
        en: "eating out dining bahire khawa food eating khabar",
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
    id: "transport",
    name: "যাতায়াত ও ভ্রমণ",
    kind: "expense",
    dot: "bg-blue-500",
    categories: [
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
        name: "ভ্রমণ",
        slug: "travel",
        en: "travel trip tour vromon",
        kind: "expense",
        icon: "plane",
        color: "#0284C7",
        tile: "bg-sky-50 text-sky-600",
        subs: [
          sub("ticket", "টিকিট", "ticket bus air plane flight"),
          sub("hotel", "হোটেল", "hotel resort room"),
          sub("tour", "ট্যুর প্যাকেজ", "tour package"),
        ],
      },
    ],
  },
  {
    id: "health",
    name: "স্বাস্থ্য ও শিক্ষা",
    kind: "expense",
    dot: "bg-rose-500",
    categories: [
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
    ],
  },
  {
    id: "family",
    name: "পরিবার ও পোষা প্রাণী",
    kind: "expense",
    dot: "bg-amber-500",
    categories: [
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
      {
        name: "পোষা প্রাণী",
        slug: "pets",
        en: "pet cat dog bird posha",
        kind: "expense",
        icon: "paw",
        color: "#EA580C",
        tile: "bg-orange-50 text-orange-600",
        subs: [
          sub("pet-food", "খাদ্য", "pet food khabar"),
          sub("vet", "ডাক্তার", "vet doctor"),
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
    id: "money",
    name: "টাকা-পয়সা",
    kind: "expense",
    dot: "bg-emerald-500",
    categories: [
      {
        name: "সঞ্চয় ও বিনিয়োগ",
        slug: "savings",
        en: "savings investment sonchoy",
        kind: "expense",
        icon: "piggy",
        color: "#059669",
        tile: "bg-emerald-50 text-emerald-700",
        subs: [
          sub("dps", "DPS", "dps deposit pension scheme"),
          sub("sanchayapatra", "সঞ্চয়পত্র", "sanchayapatra savings certificate"),
          sub("fdr", "FDR", "fdr fixed deposit"),
          sub("shares", "শেয়ার", "shares stock share market"),
          sub("gold", "সোনা", "gold sona"),
        ],
      },
      {
        name: "বীমা",
        slug: "insurance",
        en: "insurance bima premium",
        kind: "expense",
        icon: "shield",
        color: "#4F46E5",
        tile: "bg-indigo-50 text-indigo-600",
        subs: [
          sub("life", "জীবন বীমা", "life insurance"),
          sub("health", "স্বাস্থ্য বীমা", "health insurance"),
          sub("vehicle", "গাড়ির বীমা", "car vehicle insurance"),
        ],
      },
      {
        name: "ট্যাক্স ও চার্জ",
        slug: "tax-charges",
        en: "tax charges fee",
        kind: "expense",
        icon: "landmark",
        color: "#DC2626",
        tile: "bg-red-50 text-red-600",
        subs: [
          sub("income-tax", "আয়কর", "income tax return"),
          sub("bank-charge", "ব্যাংক চার্জ", "bank charge excise duty"),
          sub("cashout", "ক্যাশআউট চার্জ", "cash out charge bkash nagad"),
          sub("card-fee", "কার্ড ফি", "card fee annual"),
        ],
      },
      {
        name: "ঋণ পরিশোধ",
        slug: "loan-payment",
        en: "loan repayment emi installment credit card",
        kind: "expense",
        icon: "card",
        color: "#C026D3",
        tile: "bg-fuchsia-50 text-fuchsia-600",
        subs: [
          sub("loan", "লোনের কিস্তি", "loan installment emi kisti"),
          sub("credit-card", "ক্রেডিট কার্ডের বিল", "credit card bill"),
        ],
      },
    ],
  },
  {
    id: "giving",
    name: "দান ও সামাজিকতা",
    kind: "expense",
    dot: "bg-lime-500",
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
        name: "ধর্মীয় খরচ",
        slug: "religious",
        en: "religious qurbani fitra hajj",
        kind: "expense",
        icon: "moon",
        color: "#0D9488",
        tile: "bg-teal-50 text-teal-600",
        subs: [
          sub("qurbani", "কুরবানি", "qurbani korbani sacrifice"),
          sub("fitra", "ফিতরা", "fitra fitrah"),
          sub("hajj", "হজ / ওমরাহ", "hajj umrah"),
          sub("milad", "মিলাদ", "milad"),
        ],
      },
      {
        name: "সামাজিকতা",
        slug: "social",
        en: "social wedding birthday invitation",
        kind: "expense",
        icon: "party",
        color: "#DB2777",
        tile: "bg-pink-50 text-pink-600",
        subs: [
          sub("invite", "দাওয়াত", "invitation dawat"),
          sub("gift-out", "উপহার", "gift wedding birthday"),
          sub("chanda", "অনুষ্ঠানের চাঁদা", "chanda contribution event"),
        ],
      },
    ],
  },
  {
    id: "other",
    name: "অন্যান্য খরচ",
    kind: "expense",
    dot: "bg-slate-400",
    categories: [
      {
        name: "অন্যান্য",
        slug: "other",
        en: "other misc",
        kind: "expense",
        icon: "layers",
        color: "#64748B",
        tile: "bg-slate-100 text-slate-600",
        subs: [
          sub("fee", "ফি / জরিমানা", "fee fine charge"),
          sub("misc", "বিবিধ", "misc"),
        ],
        old: [sub("gift", "উপহার দেওয়া", "gift give")],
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
        ],
        old: [sub("rent-in", "ভাড়া আদায়", "rent income")],
      },
      {
        name: "ভাড়া থেকে আয়",
        slug: "rent-income",
        en: "rent income received vara",
        kind: "income",
        icon: "key",
        color: "#7C3AED",
        tile: "bg-violet-50 text-violet-600",
        subs: [
          sub("house", "বাসা", "house flat"),
          sub("shop", "দোকান", "shop"),
          sub("vehicle", "গাড়ি", "car vehicle"),
        ],
      },
      {
        name: "টিউশনি ও পার্ট-টাইম",
        slug: "tuition",
        en: "tuition tutor part time",
        kind: "income",
        icon: "book",
        color: "#2563EB",
        tile: "bg-blue-50 text-blue-700",
        subs: [
          sub("tuition", "টিউশনি", "tuition tutor private"),
          sub("part-time", "পার্ট-টাইম", "part time job"),
        ],
      },
      {
        name: "রেমিট্যান্স",
        slug: "remittance",
        en: "remittance probashi money sent from abroad foreign",
        kind: "income",
        icon: "plane",
        color: "#0891B2",
        tile: "bg-sky-50 text-sky-700",
        subs: [
          sub("abroad", "প্রবাস থেকে", "from abroad probashi family"),
          sub("foreign-pay", "বিদেশি পেমেন্ট", "foreign payment payoneer paypal wise"),
        ],
      },
    ],
  },
  {
    id: "extra",
    name: "বাড়তি আয়",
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
        name: "মুনাফা ও সুদ",
        slug: "profit",
        en: "profit interest dividend",
        kind: "income",
        icon: "trending",
        color: "#CA8A04",
        tile: "bg-yellow-50 text-yellow-700",
        subs: [
          sub("sanchayapatra", "সঞ্চয়পত্রের মুনাফা", "sanchayapatra profit"),
          sub("bank", "ব্যাংকের সুদ", "bank interest"),
          sub("dividend", "ডিভিডেন্ড", "dividend share"),
        ],
      },
      {
        name: "ফেরত ও ক্যাশব্যাক",
        slug: "refund",
        en: "refund cashback return",
        kind: "income",
        icon: "undo",
        color: "#0891B2",
        tile: "bg-cyan-50 text-cyan-600",
        subs: [
          sub("refund", "রিফান্ড", "refund"),
          sub("cashback", "ক্যাশব্যাক", "cashback"),
          sub("sold", "পুরোনো জিনিস বিক্রি", "sold old used"),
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
          sub("pension", "পেনশন / ভাতা", "pension allowance vata"),
          sub("misc", "বিবিধ", "misc"),
        ],
        old: [sub("profit", "সুদ / মুনাফা", "interest profit bank"), sub("refund", "ফেরত", "refund cashback")],
      },
    ],
  },
];

/* ---------- English names ---------- */

/** English for the app's own groups, categories and types, keyed by their Bangla name. */
const EN_NAMES: Record<string, string> = {
  "ঘর ও বিল": "Home & bills",
  "খাবার-দাবার": "Food & drink",
  "যাতায়াত ও ভ্রমণ": "Transport & travel",
  "স্বাস্থ্য ও শিক্ষা": "Health & education",
  "পরিবার ও পোষা প্রাণী": "Family & pets",
  "জীবনযাপন": "Lifestyle",
  "টাকা-পয়সা": "Money",
  "দান ও সামাজিকতা": "Giving & social",
  "অন্যান্য খরচ": "Other spending",
  "নিয়মিত আয়": "Regular income",
  "বাড়তি আয়": "Extra income",
  "বাসা ভাড়া": "Rent",
  "বিল": "Bills",
  "যাতায়াত": "Transport",
  "চিকিৎসা": "Health",
  "শিক্ষা": "Education",
  "পরিবার": "Family",
  "বাজার": "Groceries",
  "খাবার": "Eating out",
  "কেনাকাটা": "Shopping",
  "বিনোদন": "Entertainment",
  "ব্যক্তিগত যত্ন": "Personal care",
  "দান-সদকা": "Charity",
  "অন্যান্য": "Other",
  "বেতন": "Salary",
  "ব্যবসা": "Business",
  "উপহার": "Gifts",
  "অন্যান্য আয়": "Other income",
  "ধার": "Loan",
  "সার্ভিস চার্জ": "Service charge",
  "মেরামত": "Repairs",
  "আসবাব": "Furniture",
  "বিদ্যুৎ": "Electricity",
  "গ্যাস": "Gas",
  "পানি": "Water",
  "ইন্টারনেট": "Internet",
  "মোবাইল রিচার্জ": "Mobile recharge",
  "ডিশ / টিভি": "Dish / TV",
  "রিকশা ও CNG": "Rickshaw & CNG",
  "বাস": "Bus",
  "উবার / পাঠাও": "Uber / Pathao",
  "ট্রেন ও লঞ্চ": "Train & launch",
  "তেল / জ্বালানি": "Fuel",
  "গাড়ি মেরামত": "Vehicle repairs",
  "ডাক্তার": "Doctor",
  "ওষুধ": "Medicine",
  "টেস্ট": "Tests",
  "হাসপাতাল": "Hospital",
  "স্কুল / কলেজ ফি": "School / college fees",
  "প্রাইভেট / কোচিং": "Tutoring / coaching",
  "বই-খাতা": "Books & stationery",
  "কোর্স": "Courses",
  "সন্তান": "Children",
  "বাবা-মা": "Parents",
  "কাজের লোক": "Household help",
  "আত্মীয়স্বজন": "Relatives",
  "চাল-ডাল": "Rice & lentils",
  "মাছ-মাংস": "Fish & meat",
  "সবজি-ফল": "Vegetables & fruit",
  "মুদি": "Groceries",
  "দুধ-ডিম": "Milk & eggs",
  "নাস্তা": "Breakfast & snacks",
  "দুপুরের খাবার": "Lunch",
  "রাতের খাবার": "Dinner",
  "রেস্টুরেন্ট": "Restaurants",
  "চা-কফি": "Tea & coffee",
  "ফুড ডেলিভারি": "Food delivery",
  "পোশাক": "Clothes",
  "জুতা": "Shoes",
  "ইলেকট্রনিক্স": "Electronics",
  "ঘরের জিনিস": "Household items",
  "সিনেমা": "Movies",
  "ঘোরাঘুরি": "Outings & trips",
  "সাবস্ক্রিপশন": "Subscriptions",
  "খেলাধুলা": "Sports",
  "সেলুন / পার্লার": "Salon / parlour",
  "প্রসাধনী": "Cosmetics",
  "জিম": "Gym",
  "দান": "Donations",
  "জাকাত": "Zakat",
  "মসজিদ / মাদ্রাসা": "Mosque / madrasa",
  "উপহার দেওয়া": "Gifts given",
  "ফি / জরিমানা": "Fees / fines",
  "বিবিধ": "Misc",
  "মাসিক বেতন": "Monthly salary",
  "বোনাস": "Bonus",
  "ওভারটাইম": "Overtime",
  "বিক্রি": "Sales",
  "ফ্রিল্যান্সিং": "Freelancing",
  "ভাড়া আদায়": "Rent received",
  "পরিবার থেকে": "From family",
  "ঈদ সালামি": "Eid salami",
  "সুদ / মুনাফা": "Interest / profit",
  "ফেরত": "Refunds",
  "পেনশন / ভাতা": "Pension / allowance",
  "ভ্রমণ": "Travel",
  "টিকিট": "Tickets",
  "হোটেল": "Hotels",
  "ট্যুর প্যাকেজ": "Tour packages",
  "পোষা প্রাণী": "Pets",
  "খাদ্য": "Food",
  "সঞ্চয় ও বিনিয়োগ": "Savings & investments",
  "সঞ্চয়পত্র": "Savings certificates",
  "শেয়ার": "Shares",
  "সোনা": "Gold",
  "বীমা": "Insurance",
  "জীবন বীমা": "Life insurance",
  "স্বাস্থ্য বীমা": "Health insurance",
  "গাড়ির বীমা": "Vehicle insurance",
  "ট্যাক্স ও চার্জ": "Taxes & charges",
  "আয়কর": "Income tax",
  "ব্যাংক চার্জ": "Bank charges",
  "ক্যাশআউট চার্জ": "Cash-out charges",
  "কার্ড ফি": "Card fees",
  "ঋণ পরিশোধ": "Loan repayments",
  "লোনের কিস্তি": "Loan instalments",
  "ক্রেডিট কার্ডের বিল": "Credit card bills",
  "ধর্মীয় খরচ": "Religious",
  "কুরবানি": "Qurbani",
  "ফিতরা": "Fitra",
  "হজ / ওমরাহ": "Hajj / Umrah",
  "মিলাদ": "Milad",
  "সামাজিকতা": "Social",
  "দাওয়াত": "Invitations",
  "অনুষ্ঠানের চাঁদা": "Event contributions",
  "ভাড়া থেকে আয়": "Rental income",
  "বাসা": "House",
  "দোকান": "Shop",
  "গাড়ি": "Vehicle",
  "টিউশনি ও পার্ট-টাইম": "Tuition & part-time",
  "রেমিট্যান্স": "Remittance",
  "টিউশনি": "Tuition",
  "পার্ট-টাইম": "Part-time",
  "মুনাফা ও সুদ": "Profit & interest",
  "সঞ্চয়পত্রের মুনাফা": "Savings certificate profit",
  "ব্যাংকের সুদ": "Bank interest",
  "ডিভিডেন্ড": "Dividends",
  "ফেরত ও ক্যাশব্যাক": "Refunds & cashback",
  "রিফান্ড": "Refunds",
  "ক্যাশব্যাক": "Cashback",
  "পুরোনো জিনিস বিক্রি": "Sold used items",
};

/**
 * Bangla names shown in place of the stored one, where the stored name says too little.
 * The database keeps the old name, so no entry moves.
 */
const BN_NAMES: Record<string, string> = {
  "খাবার": "বাইরে খাওয়া",
};

/**
 * A group, category or type name in the page's language. Names stay Bangla in the
 * database; the user's own categories keep the name they gave.
 */
export const nameIn = (name: string, lang: Lang) => (lang === "en" ? EN_NAMES[name] : BN_NAMES[name]) ?? name;

/* ---------- The user's own categories ---------- */

/** A category the user made, as stored in the categories table. */
export interface CustomCategory {
  id: string;
  name: string;
  kind: Kind;
  /** Icon name, one of CUSTOM_ICONS. */
  icon: string;
  /** One of CUSTOM_COLORS' colours. */
  color: string;
  /** The id of the group it sits in. */
  group: string;
  /**
   * The category's types. On a row of one of the app's categories these are the user's
   * changes: new types, new names for the app's types (same id), and hidden: true for
   * the app's types the user deleted.
   */
  subs: { id: string; name: string; hidden?: boolean }[];
  /** Set on a row of one of the app's categories the user has hidden. */
  hidden?: boolean;
}

/** Where entries go when nothing else fits; these can't be hidden. */
export const FALLBACK_CATEGORIES = ["অন্যান্য", "অন্যান্য আয়"];

/** Icons a user's category can take (names as in components/CatIcon). */
export const CUSTOM_ICONS = [
  "paw", "wifi", "dumbbell", "baby", "plane", "gift", "coffee", "phone",
  "music", "game", "scissors", "wrench", "shirt", "fuel", "tv", "leaf",
  "laptop", "pill", "school", "home", "car", "utensils", "briefcase", "coins",
] as const;

/** Colours a user's category can take: the icon's colour and its round tile's tint. */
export const CUSTOM_COLORS = [
  { color: "#059669", tint: "#ecfdf5" },
  { color: "#0284c7", tint: "#f0f9ff" },
  { color: "#ea580c", tint: "#fff7ed" },
  { color: "#d97706", tint: "#fffbeb" },
  { color: "#e11d48", tint: "#fff1f2" },
  { color: "#7c3aed", tint: "#f5f3ff" },
  { color: "#db2777", tint: "#fdf2f8" },
  { color: "#0d9488", tint: "#f0fdfa" },
  { color: "#4f46e5", tint: "#eef2ff" },
  { color: "#475569", tint: "#f1f5f9" },
] as const;

export const NAME_MAX = 24;
export const SUBS_MAX = 12;

const tintOf = (color: string) =>
  CUSTOM_COLORS.find((c) => c.color === color.toLowerCase())?.tint ?? "#f1f5f9";

/** The group a new category lands in when its own is unknown. */
const fallbackGroup = (kind: Kind) => GROUPS.filter((g) => g.kind === kind).at(-1)!;

const BUILT_IN = new Set(GROUPS.flatMap((g) => g.categories.map((c) => c.name)));
// Shown names too: a category of the user's own called "বাইরে খাওয়া" would look like a twin.
const TAKEN = new Set([...BUILT_IN].flatMap((n) => [n, nameIn(n, "bn")]));

/** True for a name the app's own catalog already uses (or shows). */
export const isBuiltIn = (name: string) => TAKEN.has(name);

function customDef(c: CustomCategory): CategoryDef {
  return {
    name: c.name,
    slug: `my-${c.id}`,
    en: "",
    kind: c.kind,
    icon: c.icon,
    color: c.color,
    tile: "",
    tint: tintOf(c.color),
    customId: c.id,
    subs: c.subs.filter((s) => !s.hidden).map((s) => ({ id: s.id, name: s.name, en: "" })),
  };
}

/** Icon name and colours per category. */
export interface CategoryStyle {
  icon: string;
  /** Tailwind tile classes, for the app's own categories. */
  tile: string;
  /** Icon colour and tile tint, for the user's own categories. */
  color?: string;
  tint?: string;
  short: string;
}

export interface SearchHit {
  category: CategoryDef;
  sub: SubCategory | null;
}

/** The app's categories plus the user's own: everything that reads the list goes through one. */
export interface Catalog {
  custom: CustomCategory[];
  all: CategoryDef[];
  /** The groups of a kind with their categories, leaving out hidden ones. */
  groupsFor: (kind: Kind) => CategoryGroup[];
  /** Whether the user hid this one of the app's categories. */
  isHidden: (name: string) => boolean;
  /** The app's categories of a kind the user has hidden. */
  hiddenOf: (kind: Kind) => CategoryDef[];
  categoryDef: (name: string) => CategoryDef | null;
  groupOf: (name: string) => CategoryGroup | null;
  /** Category names of a kind, in catalog order. */
  names: (kind: Kind) => string[];
  colorFor: (name: string) => string;
  styleFor: (name: string) => CategoryStyle;
  subsOf: (name: string) => SubCategory[];
  /** The type's id when the category has it, otherwise null. */
  validSub: (category: string, id: unknown) => string | null;
  /** The type's name, in `lang` when given (default Bangla). */
  subName: (category: string, id: string | null | undefined, lang?: Lang) => string | null;
  /** "যাতায়াত › রিকশা ও CNG", or just the category when no type is set; in `lang` when given. */
  categoryLabel: (category: string, sub?: string | null, lang?: Lang) => string;
  /** URL slug, so category pages have plain ASCII paths (/categories/food). */
  slugFor: (name: string) => string;
  /** The category name for a slug, or null when no category has it. */
  categoryBySlug: (slug: string) => string | null;
  kindOf: (name: string) => Kind;
  /** Categories and types whose Bangla name or English words contain the query. */
  searchCategories: (query: string, kind: Kind) => SearchHit[];
}

function build(custom: CustomCategory[]): Catalog {
  const extra = new Map<string, CategoryDef[]>();
  // The user's changes to the app's own categories' types, stored on that category's row.
  const addedTypes = new Map<string, CustomCategory["subs"]>();
  const hidden = new Set<string>();
  const kept: CustomCategory[] = [];
  for (const c of custom) {
    if (BUILT_IN.has(c.name)) {
      if (c.subs.length) addedTypes.set(c.name, c.subs);
      if (c.hidden && !FALLBACK_CATEGORIES.includes(c.name)) hidden.add(c.name);
      continue;
    }
    const g = GROUPS.find((x) => x.id === c.group && x.kind === c.kind) ?? fallbackGroup(c.kind);
    extra.set(g.id, [...(extra.get(g.id) ?? []), customDef(c)]);
    kept.push(c);
  }
  const withAdded = (c: CategoryDef): CategoryDef => {
    const changes = addedTypes.get(c.name);
    if (!changes) return c;
    const own = c.subs.flatMap((b) => {
      const ch = changes.find((s) => s.id === b.id);
      if (ch?.hidden) return [];
      return [ch ? { ...b, name: ch.name } : b];
    });
    const more = changes.filter((s) => !s.hidden && !c.subs.some((b) => b.id === s.id)).map((s) => ({ id: s.id, name: s.name, en: "" }));
    return { ...c, subs: [...own, ...more] };
  };
  const groups = GROUPS.map((g) => ({ ...g, categories: [...g.categories.map(withAdded), ...(extra.get(g.id) ?? [])] }));
  const all = groups.flatMap((g) => g.categories);
  const byName = new Map(all.map((c) => [c.name, c]));
  const groupOfName = new Map(groups.flatMap((g) => g.categories.map((c) => [c.name, g] as const)));
  const other = byName.get("অন্যান্য")!;

  const subsOf = (name: string) => byName.get(name)?.subs ?? [];
  // Offered types, then retired ones that entries saved before may still carry.
  const knownSub = (name: string, id: string) =>
    subsOf(name).find((s) => s.id === id) ?? byName.get(name)?.old?.find((s) => s.id === id);
  const subName = (category: string, id: string | null | undefined, lang: Lang = "bn") => {
    const name = (id && knownSub(category, id)?.name) || null;
    return name && nameIn(name, lang);
  };

  return {
    custom: kept,
    all,
    groupsFor: (kind) =>
      groups.filter((g) => g.kind === kind).map((g) => (hidden.size ? { ...g, categories: g.categories.filter((c) => !hidden.has(c.name)) } : g)),
    isHidden: (name) => hidden.has(name),
    hiddenOf: (kind) => all.filter((c) => c.kind === kind && hidden.has(c.name)),
    categoryDef: (name) => byName.get(name) ?? null,
    groupOf: (name) => groupOfName.get(name) ?? null,
    names: (kind) => all.filter((c) => c.kind === kind).map((c) => c.name),
    colorFor: (name) => byName.get(name)?.color ?? "#64748B",
    styleFor: (name) => {
      const c = byName.get(name) ?? other;
      return { icon: c.icon, tile: c.tile, color: c.tint ? c.color : undefined, tint: c.tint, short: byName.has(name) ? c.name : name };
    },
    subsOf,
    // A retired type stays valid, so editing an old entry keeps it.
    validSub: (category, id) => (typeof id === "string" && knownSub(category, id) ? id : null),
    subName,
    categoryLabel: (category, sub, lang = "bn") => {
      const s = subName(category, sub, lang);
      const c = nameIn(category, lang);
      return s ? `${c} › ${s}` : c;
    },
    slugFor: (name) => byName.get(name)?.slug ?? "other",
    categoryBySlug: (slug) => all.find((c) => c.slug === slug)?.name ?? null,
    kindOf: (name) => byName.get(name)?.kind ?? "expense",
    searchCategories: (query, kind) => {
      const q = query.trim().toLowerCase();
      if (!q) return [];
      const has = (...texts: string[]) => texts.some((t) => t.toLowerCase().includes(q));
      const hits: SearchHit[] = [];
      for (const c of all) {
        if (c.kind !== kind || hidden.has(c.name)) continue;
        if (has(c.name, c.en, nameIn(c.name, "en"), nameIn(c.name, "bn"))) hits.push({ category: c, sub: null });
        for (const s of c.subs) if (has(s.name, s.en, nameIn(s.name, "en"))) hits.push({ category: c, sub: s });
      }
      return hits;
    },
  };
}

const built = new WeakMap<CustomCategory[], Catalog>();

/** The catalog with these user categories; the same list gives the same object. */
export function catalogFor(custom: CustomCategory[]): Catalog {
  let c = built.get(custom);
  if (!c) {
    c = build(custom);
    built.set(custom, c);
  }
  return c;
}

/** The app's own categories alone. */
export const BASE_CATALOG = build([]);

export const ALL_CATEGORIES = BASE_CATALOG.all;
/** Slugs of the app's own categories, for pages known at build time. */
export const CATEGORY_SLUGS = ALL_CATEGORIES.map((c) => c.slug);
export const colorFor = BASE_CATALOG.colorFor;

/* ---------- Suggestions for a new category's look ---------- */

const HINTS: { words: string[]; icon: (typeof CUSTOM_ICONS)[number]; group: string }[] = [
  { words: ["internet", "wifi", "ইন্টারনেট", "ওয়াইফাই", "net", "broadband"], icon: "wifi", group: "essentials" },
  { words: ["mobile", "phone", "মোবাইল", "ফোন", "recharge", "রিচার্জ"], icon: "phone", group: "essentials" },
  { words: ["pet", "cat", "dog", "বিড়াল", "কুকুর", "পোষা", "পাখি"], icon: "paw", group: "family" },
  { words: ["gym", "জিম", "fitness", "ব্যায়াম", "খেলা", "sport"], icon: "dumbbell", group: "lifestyle" },
  { words: ["baby", "child", "বাচ্চা", "শিশু", "সন্তান"], icon: "baby", group: "family" },
  { words: ["travel", "tour", "trip", "ভ্রমণ", "ট্যুর", "বেড়ানো", "plane", "বিমান"], icon: "plane", group: "transport" },
  { words: ["gift", "উপহার", "গিফট"], icon: "gift", group: "giving" },
  { words: ["tea", "coffee", "চা", "কফি", "নাস্তা", "snack"], icon: "coffee", group: "food" },
  { words: ["music", "গান", "spotify"], icon: "music", group: "lifestyle" },
  { words: ["game", "গেম", "gaming"], icon: "game", group: "lifestyle" },
  { words: ["salon", "সেলুন", "চুল", "hair", "parlour", "পার্লার"], icon: "scissors", group: "lifestyle" },
  { words: ["repair", "মেরামত", "সার্ভিস", "mechanic", "মিস্ত্রি"], icon: "wrench", group: "essentials" },
  { words: ["cloth", "কাপড়", "জামা", "পোশাক", "dress"], icon: "shirt", group: "lifestyle" },
  { words: ["fuel", "petrol", "তেল", "পেট্রোল", "অকটেন", "gas", "গ্যাস"], icon: "fuel", group: "transport" },
  { words: ["tv", "netflix", "dish", "ডিশ", "টিভি"], icon: "tv", group: "lifestyle" },
  { words: ["garden", "বাগান", "গাছ", "plant"], icon: "leaf", group: "lifestyle" },
  { words: ["laptop", "computer", "কম্পিউটার", "software", "app"], icon: "laptop", group: "lifestyle" },
  { words: ["medicine", "ওষুধ", "pharmacy"], icon: "pill", group: "health" },
  { words: ["course", "কোর্স", "tuition", "টিউশন", "বই", "book"], icon: "school", group: "health" },
  { words: ["car", "গাড়ি", "bike", "বাইক"], icon: "car", group: "transport" },
  { words: ["office", "অফিস", "কাজ", "business"], icon: "briefcase", group: "essentials" },
];

/** A look for a new category from its name: icon, colour and group. */
export function suggestLook(name: string, kind: Kind) {
  const n = name.trim().toLowerCase();
  const hit = HINTS.find((h) => h.words.some((w) => n.includes(w)));
  const groups = GROUPS.filter((g) => g.kind === kind);
  const group = (hit && groups.find((g) => g.id === hit.group)) ?? fallbackGroup(kind);
  // A colour that follows from the name, so the same name always gets the same one.
  const seed = [...n].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return {
    icon: hit?.icon ?? CUSTOM_ICONS[seed % CUSTOM_ICONS.length],
    color: CUSTOM_COLORS[seed % CUSTOM_COLORS.length].color as string,
    group: group.id,
  };
}
