/**
 * Spending by shop (/shops): an expense may carry the shop or place it was bought at (`shop`,
 * written in the add-entry sheet or picked out by the AI from what was said or a receipt). Here:
 * how much went where, and where the same thing (from the price book, lib/prices) cost less.
 * Pure, so the screen and the tests work it out the same way.
 */
import { itemName, shownUnit, type BaseUnit, type Unit } from "./prices";

/** The longest a shop's name may be. */
export const SHOP_MAX = 60;
/** Shops' names this phone remembers to offer in the add-entry sheet. */
export const RECENT_SHOPS = 30;

/** A shop's name as written: spaces tidied, cut to length; "" for nothing. */
export function cleanShop(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, SHOP_MAX).trim() : "";
}

/** "স্বপ্ন " and "স্বপ্ন", "Agora" and "agora": one shop. */
export const shopKey = (name: string) => cleanShop(name).toLowerCase();

export interface ShopRow {
  kind: string;
  amount: number;
  occurred_on: string;
  shop?: string | null;
  /** The category's name. */
  category: string;
}

export interface ShopTotal {
  /** As most recently written. */
  name: string;
  spent: number;
  visits: number;
  /** Spent a visit, rounded. */
  avg: number;
  last: string;
  /** The category most spent on there. */
  top: string | null;
  /** Its part of all spending with a shop, 0 to 1. */
  share: number;
}

const paisa = (n: number) => Math.round(n * 100) / 100;

/** Expenses by shop, most spent first; and how much has no shop written. */
export function shopTotals(rows: ShopRow[]): { shops: ShopTotal[]; named: number; unnamed: number } {
  const groups = new Map<string, { name: string; nameOn: string; spent: number; visits: number; last: string; cats: Map<string, number> }>();
  let unnamed = 0;
  for (const r of rows) {
    if (r.kind !== "expense") continue;
    const name = cleanShop(r.shop);
    if (!name) {
      unnamed += r.amount;
      continue;
    }
    const key = shopKey(name);
    const g = groups.get(key) ?? { name, nameOn: r.occurred_on, spent: 0, visits: 0, last: r.occurred_on, cats: new Map() };
    g.spent += r.amount;
    g.visits += 1;
    if (r.occurred_on > g.last) g.last = r.occurred_on;
    if (r.occurred_on >= g.nameOn) {
      g.name = name;
      g.nameOn = r.occurred_on;
    }
    g.cats.set(r.category, (g.cats.get(r.category) ?? 0) + r.amount);
    groups.set(key, g);
  }
  const named = paisa([...groups.values()].reduce((s, g) => s + g.spent, 0));
  const shops = [...groups.values()]
    .map((g) => ({
      name: g.name,
      spent: paisa(g.spent),
      visits: g.visits,
      avg: Math.round(g.spent / g.visits),
      last: g.last,
      top: [...g.cats].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      share: named > 0 ? g.spent / named : 0,
    }))
    .sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name));
  return { shops, named, unnamed: paisa(unnamed) };
}

/** One thing bought with a quantity (a price note), and the shop it was bought at. */
export interface ShopPurchase {
  item: string;
  qty: number;
  unit: BaseUnit;
  amount: number;
  date: string;
  shop: string | null;
}

export interface CheaperAt {
  item: string;
  unit: Unit;
  /** Each shop's price for one shown unit (its last purchase there), cheapest first. */
  shops: { name: string; price: number; date: string; times: number }[];
  /** The dearest less the cheapest, a unit. */
  gap: number;
  /** The gap as a part of the dearest, 0 to 1. */
  saving: number;
}

/**
 * The things bought at two shops or more, with each shop's latest price: where it was cheaper,
 * the biggest difference first. A shop's latest price, not its average, so an old price doesn't
 * make a shop look cheaper than it is now.
 */
export function cheaperAt(purchases: ShopPurchase[]): CheaperAt[] {
  const items = new Map<string, ShopPurchase[]>();
  for (const p of purchases) {
    if (!(p.qty > 0) || !(p.amount > 0) || !cleanShop(p.shop)) continue;
    const key = `${itemName(p.item).toLowerCase()}|${p.unit}`;
    items.set(key, [...(items.get(key) ?? []), p]);
  }
  const out: CheaperAt[] = [];
  for (const list of items.values()) {
    const { unit, per } = shownUnit(list[0].item, list[0].unit);
    const byShop = new Map<string, { name: string; price: number; date: string; times: number }>();
    for (const p of list) {
      const key = shopKey(p.shop!);
      const price = paisa((p.amount / p.qty) * per);
      const had = byShop.get(key);
      if (!had) byShop.set(key, { name: cleanShop(p.shop), price, date: p.date, times: 1 });
      else {
        had.times += 1;
        if (p.date >= had.date) Object.assign(had, { name: cleanShop(p.shop), price, date: p.date });
      }
    }
    if (byShop.size < 2) continue;
    const shops = [...byShop.values()].sort((a, b) => a.price - b.price || b.date.localeCompare(a.date));
    const high = shops[shops.length - 1].price;
    const gap = paisa(high - shops[0].price);
    if (gap <= 0) continue;
    const latest = list.reduce((a, b) => (b.date > a.date ? b : a));
    out.push({ item: itemName(latest.item), unit, shops, gap, saving: high > 0 ? gap / high : 0 });
  }
  return out.sort((a, b) => b.saving - a.saving || a.item.localeCompare(b.item));
}

/** Shops' names to offer, most recently used first, each once. */
export function recentShops(names: string[], most = RECENT_SHOPS): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of names) {
    const name = cleanShop(n);
    const key = shopKey(name);
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= most) break;
  }
  return out;
}

/** The periods the shops screen shows: this month, the last three months, the last year. */
export const SHOP_PERIODS = ["month", "three", "year"] as const;
export type ShopPeriod = (typeof SHOP_PERIODS)[number];

/** A period's first day (`today` is YYYY-MM-DD): the month's 1st, two months before that, or a year back. */
export function periodStart(period: ShopPeriod, today: string): string {
  if (period === "year") {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 364);
    return d.toISOString().slice(0, 10);
  }
  const back = period === "three" ? 2 : 0;
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1 - back;
  const year = y + Math.floor(m / 12);
  const month = ((m % 12) + 12) % 12;
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}
