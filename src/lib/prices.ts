/**
 * The price book (/prices): what a kilo of rice, a litre of oil or a hali of eggs cost each time
 * it was bought, worked out from the entries themselves ("চাল ৫ কেজি ৪২০ টাকা": ৳ 84 a kilo).
 * The AI notes the thing, how much and in what (`ParsedEntry.item`, `qty`, `unit`); each is kept
 * in `price_notes` against its entry, in a base unit (kilo, litre or piece). The price is the
 * entry's amount over that, read each time, so an entry's amount changed later changes its price.
 */

/** The units the AI may name, and what each is in the base units kept. */
export const UNITS = {
  kg: { base: "kg", per: 1 },
  g: { base: "kg", per: 0.001 },
  l: { base: "l", per: 1 },
  ml: { base: "l", per: 0.001 },
  pc: { base: "pc", per: 1 },
  dozen: { base: "pc", per: 12 },
  hali: { base: "pc", per: 4 },
} as const;
export type Unit = keyof typeof UNITS;
export type BaseUnit = (typeof UNITS)[Unit]["base"];
export const isUnit = (u: unknown): u is Unit => typeof u === "string" && u in UNITS;

/** One thing bought, as kept: its name, and how much in a base unit. */
export interface PriceNote {
  item: string;
  qty: number;
  unit: BaseUnit;
}

/** The thing's name as one: "  সয়াবিন  তেল " and "সয়াবিন তেল" are the same thing. */
export const itemName = (name: string) => name.trim().replace(/\s+/g, " ").slice(0, 40);
const itemKey = (name: string) => itemName(name).toLowerCase();

/** What the AI said, checked and put in a base unit; null when it isn't one thing with a quantity. */
export function priceNote(item: unknown, qty: unknown, unit: unknown): PriceNote | null {
  const name = typeof item === "string" ? itemName(item) : "";
  const n = typeof qty === "number" ? qty : Number(qty);
  if (!name || !isUnit(unit) || !Number.isFinite(n) || n <= 0) return null;
  const base = Math.round(n * UNITS[unit].per * 1000) / 1000;
  if (base <= 0 || base > 100_000) return null;
  return { item: name, qty: base, unit: UNITS[unit].base };
}

/** One purchase: a kept note with its entry's amount and day. */
export interface Purchase {
  item: string;
  qty: number;
  unit: BaseUnit;
  amount: number;
  date: string;
  note: string | null;
}

/**
 * The unit a price is shown in: a kilo, a litre, and pieces by the hali for eggs (as they are sold
 * here) or one by one for anything else.
 */
export function shownUnit(item: string, unit: BaseUnit): { unit: Unit; per: number } {
  if (unit === "pc" && /ডিম|egg/i.test(item)) return { unit: "hali", per: 4 };
  return { unit, per: 1 };
}

export interface PricePoint {
  date: string;
  /** Taka for one shown unit. */
  price: number;
  qty: number;
  amount: number;
  note: string | null;
}

export interface ItemPrices {
  item: string;
  unit: Unit;
  /** Every purchase, newest first. */
  points: PricePoint[];
  latest: PricePoint;
  /** The purchase before the latest, if any. */
  before: PricePoint | null;
  /** The latest against the one before, in percent (above 0: dearer). */
  change: number | null;
  low: number;
  high: number;
}

const paisa = (n: number) => Math.round(n * 100) / 100;

/** The purchases by thing: each one's prices newest first, most recently bought things first. */
export function priceBook(purchases: Purchase[]): ItemPrices[] {
  const groups = new Map<string, Purchase[]>();
  for (const p of purchases) {
    if (!(p.qty > 0) || !(p.amount > 0)) continue;
    const key = `${itemKey(p.item)}|${p.unit}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const items: ItemPrices[] = [];
  for (const list of groups.values()) {
    const { unit, per } = shownUnit(list[0].item, list[0].unit);
    const points = list
      .map((p) => ({ date: p.date, price: paisa((p.amount / p.qty) * per), qty: p.qty / per, amount: p.amount, note: p.note }))
      .sort((a, b) => b.date.localeCompare(a.date));
    const [latest, before = null] = points;
    const prices = points.map((x) => x.price);
    items.push({
      // The name as most recently written.
      item: itemName(list.reduce((a, b) => (b.date > a.date ? b : a)).item),
      unit,
      points,
      latest,
      before,
      change: before && before.price > 0 ? Math.round(((latest.price - before.price) / before.price) * 1000) / 10 : null,
      low: Math.min(...prices),
      high: Math.max(...prices),
    });
  }
  return items.sort((a, b) => b.latest.date.localeCompare(a.latest.date) || a.item.localeCompare(b.item));
}

/** A unit's name in the page's language: "কেজি", "kg"; "হালি", "hali". */
export function unitLabel(unit: Unit, t: (bn: string, en: string) => string): string {
  const names: Record<Unit, [string, string]> = {
    kg: ["কেজি", "kg"],
    g: ["গ্রাম", "g"],
    l: ["লিটার", "litre"],
    ml: ["মি.লি.", "ml"],
    pc: ["টি", "pc"],
    dozen: ["ডজন", "dozen"],
    hali: ["হালি", "hali"],
  };
  return t(...names[unit]);
}

/**
 * The quantity on an entry's card and what one unit came to: "৫ কেজি · কেজি ৳ 84". Null when the
 * entry isn't one thing bought with a quantity.
 */
export function quantityLine(
  e: { item?: string; qty?: number; unit?: string; amount: number },
  t: (bn: string, en: string) => string,
  num: (n: number) => string,
  money: (n: number) => string,
): string | null {
  const p = priceNote(e.item, e.qty, e.unit);
  if (!p || !isUnit(e.unit) || !(e.amount > 0)) return null;
  const shown = shownUnit(p.item, p.unit);
  const each = Math.round((e.amount / p.qty) * shown.per * 100) / 100;
  return `${num(e.qty!)} ${unitLabel(e.unit, t)} · ${unitLabel(shown.unit, t)} ${money(each)}`;
}
