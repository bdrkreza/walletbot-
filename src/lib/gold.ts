/**
 * Gold and silver at today's price (/worth, /zakat): the rates per vori, kept once and used by
 * every gold asset, and weights in the jeweller's units. Pure, so the screens and the tests work
 * it out the same way.
 *
 * 1 vori (tola) = 16 ana = 96 rati = 11.664 grams.
 */

export const METALS = ["22", "21", "18", "trad", "silver"] as const;
export type Metal = (typeof METALS)[number];
export const isMetal = (v: unknown): v is Metal => typeof v === "string" && (METALS as readonly string[]).includes(v);

/** Today's price of one vori of each, as the user last set it; a metal with no price is left out. */
export type MetalRates = Partial<Record<Metal, number>>;

export const GRAMS_PER_VORI = 11.664;
const ANA = 16;
const RATI = 6;

/** A rate this many days old asks to be set again. */
export const STALE_DAYS = 7;

/** Vori from vori, ana and rati as typed (each may be 0). */
export function toVori(vori: number, ana: number, rati: number): number {
  return Math.round((vori + ana / ANA + rati / (ANA * RATI)) * 10_000) / 10_000;
}

/** Vori into whole vori, ana and rati (rati to one decimal), as a jeweller says it. */
export function splitVori(v: number): { vori: number; ana: number; rati: number } {
  const total = Math.round(v * ANA * RATI * 10) / 10;
  const vori = Math.floor(total / (ANA * RATI) + 1e-9);
  const rest = Math.round((total - vori * ANA * RATI) * 10) / 10;
  const ana = Math.floor(rest / RATI + 1e-9);
  const rati = Math.round((rest - ana * RATI) * 10) / 10;
  return { vori, ana, rati };
}

export const grams = (v: number) => Math.round(v * GRAMS_PER_VORI * 100) / 100;

/** What a weight of a metal is worth at the rates, or null when its rate isn't set. */
export function metalValue(vori: number, metal: Metal, rates: MetalRates): number | null {
  const rate = rates[metal];
  return rate && rate > 0 ? Math.round(vori * rate) : null;
}

/** Whether rates set on `setOn` are old enough to ask for today's. */
export function stale(setOn: string | null, today: string): boolean {
  if (!setOn) return true;
  return (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${setOn}T12:00:00Z`)) / 86_400_000 >= STALE_DAYS;
}

/**
 * Gold and silver for zakat: the weight of each, and what the gold is worth a vori on average
 * (its karats mixed). An asset with no weight, or a metal with no rate, is left out.
 */
export function zakatMetals(assets: { vori?: number | null; metal?: Metal | null }[], rates: MetalRates) {
  let goldVori = 0;
  let goldValue = 0;
  let silverVori = 0;
  for (const a of assets) {
    if (!a.vori || !a.metal) continue;
    if (a.metal === "silver") {
      silverVori += a.vori;
      continue;
    }
    const v = metalValue(a.vori, a.metal, rates);
    if (v === null) continue;
    goldVori += a.vori;
    goldValue += v;
  }
  const round = (n: number) => Math.round(n * 10_000) / 10_000;
  return {
    goldVori: round(goldVori),
    goldPrice: goldVori > 0 ? Math.round(goldValue / goldVori) : null,
    silverVori: round(silverVori),
    silverPrice: rates.silver && rates.silver > 0 ? rates.silver : null,
  };
}

/** Rates as stored (jsonb), kept only where they read as a sensible price. */
export function readRates(raw: unknown): MetalRates {
  const out: MetalRates = {};
  if (!raw || typeof raw !== "object") return out;
  for (const m of METALS) {
    const n = Number((raw as Record<string, unknown>)[m]);
    if (Number.isFinite(n) && n > 0 && n < 1e8) out[m] = Math.round(n * 100) / 100;
  }
  return out;
}
