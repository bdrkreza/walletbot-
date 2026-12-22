import type { Due } from "@/lib/dues-account";
import type { T } from "@/lib/i18n";
import type { ParsedEntry } from "@/lib/parse";

/** The English side of every message, so a test can read what the user would. */
export const t: T = (_bn, en) => en;

let next = 0;
/** A due with the fields a test doesn't care about filled in. */
export function due(fields: Partial<Due> & Pick<Due, "person" | "direction" | "amount">): Due {
  next++;
  return {
    id: `d${next}`,
    note: null,
    occurred_on: "2026-01-01",
    due_on: null,
    wallet: null,
    settled_wallet: null,
    part_of: null,
    settled: false,
    ...fields,
  };
}

/** Money paid back as the chat's card has it: "back" they paid me, "repaid" I paid them. */
export function payback(way: "back" | "repaid", person: string, amount: number, wallet?: ParsedEntry["wallet"]): ParsedEntry {
  return { type: way === "back" ? "debt_back" : "debt_repaid", amount, person, category: "ধার", note: "", date: "2026-02-01", wallet };
}
