/**
 * The electricity bill (/power): what so many units cost on Bangladesh's residential (LT-A)
 * tariff, how many units a prepaid recharge buys, and, from meter readings written now and then,
 * what this month will come to. Pure, so the screen and the tests work it out the same way.
 *
 * The tariff is the one from the June 2026 billing month, as published by calculators online
 * (not checked against BERC's order): each step's rate applies to the units inside it, but at 50
 * units or fewer every unit is at the lifeline rate. It can be changed on the screen, and is kept
 * on the phone.
 */

export interface Tariff {
  /** Taka a unit when the month's use is LIFELINE units or fewer. */
  lifeline: number;
  /** Each step's top (null for the last) and taka a unit inside it. */
  steps: { upTo: number | null; rate: number }[];
  /** Demand charge: taka a month per kW of sanctioned load. */
  demand: number;
  /** VAT, in percent, on energy and demand. */
  vat: number;
}

export const LIFELINE = 50;
export const TARIFF_FROM = "2026-06";
export const TARIFF: Tariff = {
  lifeline: 4.63,
  steps: [
    { upTo: 75, rate: 5.26 },
    { upTo: 200, rate: 8.5 },
    { upTo: 300, rate: 9.1 },
    { upTo: 400, rate: 9.62 },
    { upTo: 600, rate: 15.01 },
    { upTo: null, rate: 17.35 },
  ],
  demand: 42,
  vat: 5,
};

export interface PowerSetup {
  /** Sanctioned load, kW. */
  load: number;
  /** Meter rent a month, taka (outside VAT). */
  rent: number;
  tariff: Tariff;
}

export const SETUP: PowerSetup = { load: 2, rent: 0, tariff: TARIFF };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Taka for the units alone. */
export function energyCost(units: number, t: Tariff = TARIFF): number {
  if (!(units > 0)) return 0;
  if (units <= LIFELINE) return round2(units * t.lifeline);
  let left = units;
  let from = 0;
  let sum = 0;
  for (const s of t.steps) {
    const width = s.upTo === null ? left : Math.min(left, s.upTo - from);
    if (width <= 0) break;
    sum += width * s.rate;
    left -= width;
    if (s.upTo !== null) from = s.upTo;
    if (left <= 0) break;
  }
  return round2(sum);
}

export interface Bill {
  energy: number;
  demand: number;
  vat: number;
  rent: number;
  total: number;
}

/** The month's bill for so many units. */
export function billFor(units: number, s: PowerSetup = SETUP): Bill {
  const energy = energyCost(units, s.tariff);
  const demand = round2(Math.max(0, s.load) * s.tariff.demand);
  const vat = round2(((energy + demand) * s.tariff.vat) / 100);
  const rent = round2(Math.max(0, s.rent));
  return { energy, demand, vat, rent, total: round2(energy + demand + vat + rent) };
}

/**
 * About how many units a month `taka` buys, the month's demand charge, VAT and rent taken out
 * first (a prepaid meter takes them from the first recharge of the month). To a tenth of a unit.
 */
export function unitsFor(taka: number, s: PowerSetup = SETUP): number {
  if (!(taka > billFor(0, s).total)) return 0;
  let lo = 0;
  let hi = 100_000;
  while (hi - lo > 0.05) {
    const mid = (lo + hi) / 2;
    if (billFor(mid, s).total <= taka) lo = mid;
    else hi = mid;
  }
  return Math.floor(lo * 10) / 10;
}

export interface Reading {
  id: string;
  /** YYYY-MM-DD */
  on: string;
  /** What the meter showed, in units (kWh). */
  reading: number;
}

export interface MonthUse {
  /** Units a day, going by the readings used. */
  perDay: number;
  /** Units used this month up to the latest reading. */
  used: number;
  /** The whole month at that pace. */
  projected: number;
  /** The readings the pace comes from. */
  from: string;
  to: string;
}

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);
const between = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);
const nextMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
};

/**
 * This month's use from the meter readings: the pace between the latest reading and the one
 * before the month began (or this month's first, when there is none), the reading at the month's
 * start worked out at that pace. Null without two readings a day or more apart, or when the
 * meter went backwards (a new meter: start the readings again).
 */
export function monthUse(readings: Reading[], today: string): MonthUse | null {
  const start = `${today.slice(0, 7)}-01`;
  const end = nextMonth(today.slice(0, 7));
  const list = readings.filter((r) => r.on <= today && Number.isFinite(r.reading)).sort((a, b) => a.on.localeCompare(b.on));
  if (list.length < 2) return null;
  const last = list[list.length - 1];
  const before = [...list].reverse().find((r) => r.on <= start && r.on < last.on);
  const base = before ?? list.find((r) => r.on >= start && r.on < last.on);
  if (!base) return null;
  const days = between(base.on, last.on);
  if (days < 1 || last.reading < base.reading) return null;
  const perDay = (last.reading - base.reading) / days;
  const atStart = base.reading + perDay * between(base.on, start);
  const used = Math.max(0, last.reading - atStart);
  const projected = used + perDay * Math.max(0, between(last.on, end));
  return { perDay: round2(perDay), used: Math.round(used), projected: Math.round(projected), from: base.on, to: last.on };
}
