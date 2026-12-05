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
  বাজার: "#7B6CE0",
  যাতায়াত: "#2A9FD0",
  বিল: "#E8795A",
  "বাসা ভাড়া": "#5C8A6B",
  চিকিৎসা: "#D9657E",
  শিক্ষা: "#4A7BC8",
  কেনাকাটা: "#B5679C",
  বিনোদন: "#C9A227",
  অন্যান্য: "#7A8982",
  বেতন: "#12805A",
  ব্যবসা: "#0E6B72",
  উপহার: "#C06A9B",
  "অন্যান্য আয়": "#12805A",
};

export const colorFor = (name: string) => CATEGORY_COLORS[name] ?? "#7A8982";
