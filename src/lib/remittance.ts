/**
 * Remittances and foreign money (/remittance): money sent home from abroad, in its own currency,
 * at the rate the bank or exchange house gave, with the government's incentive on top; and a
 * converter for anything else priced in a foreign currency. Pure, so the screen, the server and
 * the tests work it out the same way. Each remittance is also an income entry in taka.
 */

export interface Currency {
  code: string;
  bn: string;
  en: string;
  symbol: string;
}

/** The currencies most sent home in, roughly by how often. */
export const CURRENCIES: Currency[] = [
  { code: "USD", bn: "ডলার", en: "US dollar", symbol: "$" },
  { code: "SAR", bn: "সৌদি রিয়াল", en: "Saudi riyal", symbol: "SAR" },
  { code: "AED", bn: "দিরহাম", en: "UAE dirham", symbol: "AED" },
  { code: "MYR", bn: "রিঙ্গিত", en: "Ringgit", symbol: "RM" },
  { code: "QAR", bn: "কাতারি রিয়াল", en: "Qatari riyal", symbol: "QAR" },
  { code: "KWD", bn: "কুয়েতি দিনার", en: "Kuwaiti dinar", symbol: "KWD" },
  { code: "OMR", bn: "ওমানি রিয়াল", en: "Omani rial", symbol: "OMR" },
  { code: "BHD", bn: "বাহরাইনি দিনার", en: "Bahraini dinar", symbol: "BHD" },
  { code: "SGD", bn: "সিঙ্গাপুর ডলার", en: "Singapore dollar", symbol: "S$" },
  { code: "GBP", bn: "পাউন্ড", en: "Pound", symbol: "£" },
  { code: "EUR", bn: "ইউরো", en: "Euro", symbol: "€" },
  { code: "AUD", bn: "অস্ট্রেলিয়ান ডলার", en: "Australian dollar", symbol: "A$" },
  { code: "CAD", bn: "কানাডিয়ান ডলার", en: "Canadian dollar", symbol: "C$" },
  { code: "JPY", bn: "ইয়েন", en: "Yen", symbol: "¥" },
  { code: "KRW", bn: "কোরিয়ান ওন", en: "Korean won", symbol: "₩" },
  { code: "INR", bn: "রুপি", en: "Indian rupee", symbol: "₹" },
];
export const isCurrency = (v: unknown): v is string => typeof v === "string" && CURRENCIES.some((c) => c.code === v);
export const currencyOf = (code: string) => CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];

/** The income category a remittance is written in. */
export const REMITTANCE_CATEGORY = "রেমিট্যান্স";
/** The government's incentive on money sent through banks and exchange houses, as a share. */
export const INCENTIVE = 0.025;

export interface Remittance {
  id: string;
  sender: string;
  currency: string;
  /** In the foreign currency. */
  fx: number;
  /** Taka for one unit of it. */
  rate: number;
  /** The incentive as a share (0.025 for 2.5%), 0 for none. */
  incentive: number;
  date: string;
  wallet: string;
  /** The income entry written for it. */
  tx: string | null;
}

const paisa = (n: number) => Math.round(n * 100) / 100;

/** What it comes to in taka: at the rate, the incentive on that, and both together. */
export function inTaka(fx: number, rate: number, incentive: number): { taka: number; incentive: number; total: number } {
  const taka = paisa(fx * rate);
  const extra = paisa(taka * incentive);
  return { taka, incentive: extra, total: paisa(taka + extra) };
}

/** The rate each currency was last received at, newest first (the converter's starting rates). */
export function lastRates(list: Remittance[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of [...list].sort((a, b) => b.date.localeCompare(a.date))) if (!(r.currency in out)) out[r.currency] = r.rate;
  return out;
}

export interface RemitSummary {
  count: number;
  taka: number;
  incentive: number;
  total: number;
  /** Per currency: how much came in it, what it came to, and the rate on average. */
  currencies: { code: string; fx: number; taka: number; rate: number }[];
  /** Per sender, most first. */
  senders: { name: string; total: number; count: number }[];
}

/** The remittances between two days (both counted), added up. */
export function remitSummary(list: Remittance[], from: string, to: string): RemitSummary {
  const within = list.filter((r) => r.date >= from && r.date <= to);
  const byCode = new Map<string, { fx: number; taka: number }>();
  const bySender = new Map<string, { name: string; total: number; count: number }>();
  let taka = 0;
  let incentive = 0;
  for (const r of within) {
    const t = inTaka(r.fx, r.rate, r.incentive);
    taka += t.taka;
    incentive += t.incentive;
    const c = byCode.get(r.currency) ?? { fx: 0, taka: 0 };
    c.fx += r.fx;
    c.taka += t.taka;
    byCode.set(r.currency, c);
    const key = r.sender.trim().toLowerCase() || "-";
    const s = bySender.get(key) ?? { name: r.sender.trim(), total: 0, count: 0 };
    s.total += t.total;
    s.count++;
    bySender.set(key, s);
  }
  return {
    count: within.length,
    taka: paisa(taka),
    incentive: paisa(incentive),
    total: paisa(taka + incentive),
    currencies: [...byCode]
      .map(([code, c]) => ({ code, fx: paisa(c.fx), taka: paisa(c.taka), rate: c.fx > 0 ? paisa(c.taka / c.fx) : 0 }))
      .sort((a, b) => b.taka - a.taka),
    senders: [...bySender.values()].map((s) => ({ ...s, total: paisa(s.total) })).sort((a, b) => b.total - a.total),
  };
}

/** The entry's note: "আব্বু · $500 × ৳122.50 + প্রণোদনা 2.5%". */
export function remitNote(r: Pick<Remittance, "sender" | "currency" | "fx" | "rate" | "incentive">, t: (bn: string, en: string) => string): string {
  const c = currencyOf(r.currency);
  const amount = `${c.symbol === c.code ? `${c.code} ` : c.symbol}${r.fx}`;
  const extra = r.incentive > 0 ? t(` + প্রণোদনা ${paisa(r.incentive * 100)}%`, ` + ${paisa(r.incentive * 100)}% incentive`) : "";
  return [r.sender.trim(), `${amount} × ৳${r.rate}${extra}`].filter(Boolean).join(" · ").slice(0, 100);
}
