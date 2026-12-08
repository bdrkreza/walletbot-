import { tFor, type Lang } from "./i18n";

export type BudgetLevel = "ok" | "warn" | "over";

export interface BudgetStatus {
  pct: number; // can exceed 100
  level: BudgetLevel;
  color: string; // bar / accent
  text: string; // readable text colour on a light card
  label: string;
}

export function budgetStatus(spent: number, budget: number, lang: Lang = "bn"): BudgetStatus {
  const t = tFor(lang);
  const pct = budget > 0 ? (spent / budget) * 100 : 0;
  if (pct >= 100) {
    return { pct, level: "over", color: "#c2432b", text: "#a33a20", label: t("বাজেট ছাড়িয়ে গেছে", "Over budget") };
  }
  if (pct >= 80) {
    return { pct, level: "warn", color: "#e0a02b", text: "#7a4a10", label: t("বাজেট প্রায় শেষ", "Budget almost used") };
  }
  return { pct, level: "ok", color: "#12805a", text: "#12805a", label: t("ঠিক আছে", "On track") };
}

/** Accepts Bangla or English digits and commas. Returns null for blank, NaN for invalid. */
export function parseAmountInput(raw: string): number | null {
  const ascii = raw
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
    .replace(/[,\s৳]/g, "");
  if (ascii === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(ascii)) return Number.NaN;
  return Number(ascii);
}
