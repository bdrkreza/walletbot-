/**
 * The kinds of entry the AI makes (lib/parse.ts). Kept apart from it so a screen can use them
 * without loading the AI providers' code.
 */
export type EntryType = "expense" | "income" | "debt_lent" | "debt_borrowed" | "debt_back" | "debt_repaid";

/** Every kind of entry the AI can make, in the order the forms offer them. */
export const ENTRY_TYPES: readonly EntryType[] = ["expense", "income", "debt_lent", "debt_borrowed", "debt_back", "debt_repaid"];

/** Money coming back on a due, or paid back: it settles dues that are there, it makes none. */
export const isPayback = (type: EntryType) => type === "debt_back" || type === "debt_repaid";
