/**
 * The shopping list (/shopping): what to buy, written as it is said ("চাল ৫ কেজি", "২ হালি ডিম"),
 * with what it should come to from the price book, and, once bought, an expense written from it.
 * Pure, so the screen, the server and the tests read a line the same way.
 */
import { isUnit, itemName, priceBook, UNITS, type BaseUnit, type Purchase, type Unit } from "./prices";

export interface ShoppingItem {
  id: string;
  name: string;
  qty: number | null;
  unit: Unit | null;
  done: boolean;
  /** What was paid, when bought with an expense written. */
  amount: number | null;
  /** The expense written for it, if any. */
  tx: string | null;
}

/** The words for each unit, Bangla and English, as people write them. */
const UNIT_WORDS: [RegExp, Unit][] = [
  [/^(কেজি|কিলো|kg|kgs|kilo|kilos)$/i, "kg"],
  [/^(গ্রাম|গ্রা|g|gm|gms|gram|grams)$/i, "g"],
  [/^(লিটার|লি|l|ltr|litre|liter|litres|liters)$/i, "l"],
  [/^(মিলি|মি\.লি\.|ml)$/i, "ml"],
  [/^(টা|টি|পিস|খানা|pc|pcs|piece|pieces)$/i, "pc"],
  [/^(ডজন|dozen|dz)$/i, "dozen"],
  [/^(হালি|hali)$/i, "hali"],
];

/** Number words people say instead of digits. */
const WORD_NUMBERS = new Map(Object.entries({ আধা: 0.5, আধ: 0.5, পোয়া: 0.25, দেড়: 1.5, আড়াই: 2.5, half: 0.5 }).map(([w, n]) => [w.normalize("NFC"), n]));

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const toAscii = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

function unitOf(word: string): Unit | null {
  for (const [re, unit] of UNIT_WORDS) if (re.test(word)) return unit;
  return null;
}

function numberOf(word: string): number | null {
  const said = WORD_NUMBERS.get(word.normalize("NFC").toLowerCase());
  if (said !== undefined) return said;
  const n = Number(toAscii(word).replace(/,/g, ""));
  return /^[\d.,]+$/.test(toAscii(word)) && Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * A line as written, split into the thing and how much: "চাল ৫ কেজি", "৫ কেজি চাল", "ডিম ২ হালি",
 * "আধা কেজি মরিচ", "5kg rice". With no quantity, just the name.
 */
export function parseItem(text: string): { name: string; qty: number | null; unit: Unit | null } {
  // "5kg" written as one word: split the number from the unit.
  const words = toAscii(text.trim())
    .replace(/(\d)([^\d\s.,])/g, "$1 $2")
    .split(/\s+/)
    .filter(Boolean);
  for (let i = 0; i < words.length - 1; i++) {
    const qty = numberOf(words[i]);
    const unit = qty === null ? null : unitOf(words[i + 1]);
    if (qty !== null && unit) {
      const name = itemName([...words.slice(0, i), ...words.slice(i + 2)].join(" "));
      if (name) return { name, qty, unit };
    }
  }
  return { name: itemName(text), qty: null, unit: null };
}

/** What one base unit (a kilo, a litre, a piece) of each thing last cost, from the price book. */
export interface UnitPrice {
  item: string;
  base: BaseUnit;
  /** Taka for one base unit. */
  price: number;
}

const key = (name: string) => itemName(name).toLowerCase();

export function unitPrices(purchases: Purchase[]): UnitPrice[] {
  return priceBook(purchases).map((p) => {
    const base = UNITS[p.unit].base;
    const per = p.unit === "hali" ? 4 : 1;
    return { item: p.item, base, price: Math.round((p.latest.price / per) * 10000) / 10000 };
  });
}

/** What a thing on the list should cost, from the last time it was bought; null when unknown. */
export function estimate(item: Pick<ShoppingItem, "name" | "qty" | "unit">, prices: UnitPrice[]): number | null {
  if (item.qty === null || !item.unit || !isUnit(item.unit)) return null;
  const { base, per } = UNITS[item.unit];
  const known = prices.find((p) => key(p.item) === key(item.name) && p.base === base);
  if (!known) return null;
  return Math.round(item.qty * per * known.price);
}

/** The list's estimate in all, and how many things on it have none. */
export function listEstimate(items: ShoppingItem[], prices: UnitPrice[]): { total: number; unknown: number } {
  let total = 0;
  let unknown = 0;
  for (const i of items) {
    if (i.done) continue;
    const e = estimate(i, prices);
    if (e === null) unknown++;
    else total += e;
  }
  return { total, unknown };
}

/**
 * Things bought before and not on the list now, most recently bought first: offered as one-tap
 * additions.
 */
export function suggestions(prices: UnitPrice[], items: ShoppingItem[], count = 8): string[] {
  const on = new Set(items.filter((i) => !i.done).map((i) => key(i.name)));
  return prices.map((p) => p.item).filter((name) => !on.has(key(name))).slice(0, count);
}

/** The list as text to send to whoever goes to the market. */
export function listText(items: ShoppingItem[], title: string, qtyText: (i: ShoppingItem) => string): string {
  const left = items.filter((i) => !i.done);
  return [title, ...left.map((i) => `• ${i.name}${i.qty !== null && i.unit ? ` ${qtyText(i)}` : ""}`)].join("\n");
}
