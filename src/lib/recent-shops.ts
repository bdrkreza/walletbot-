/**
 * The shops' names written on this phone lately, newest first, offered in the add-entry sheet's
 * shop field so a shop is written the same way each time (lib/shops counts "স্বপ্ন" once however
 * it is spelled, but typing it again is slower). Kept in localStorage; wiped on logout.
 */
import { recentShops } from "./shops";

const KEY = "walletbot:shops";

export function readRecentShops(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? recentShops(v.filter((x): x is string => typeof x === "string")) : [];
  } catch {
    return [];
  }
}

/** Puts a shop first in the list (and the shops screen's ones after those written here). */
export function rememberShops(names: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(recentShops([...names, ...readRecentShops()])));
  } catch {
    // Storage full or blocked: the field simply offers nothing.
  }
}
