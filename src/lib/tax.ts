/**
 * An estimate of a person's income tax in Bangladesh (/tax), from the income written down in the
 * app. Pure, so the screen and the tests work it out the same way. Not tax advice: the rules are
 * those of the Finance Act 2026 as reported when written (December 2026); RULES says which years.
 *
 * An income year runs from 1 July to 30 June; its tax is paid in the tax year named after the next
 * one ("income year 2025-26" is "tax year 2026-27", its return due by 30 November 2026).
 */
import { addMonths } from "./deposits";

/** Who is paying: each has its own tax-free limit. */
export type Payer = "general" | "woman" | "disabled" | "fighter";
export const PAYERS: readonly Payer[] = ["general", "woman", "disabled", "fighter"];
export const isPayer = (v: unknown): v is Payer => typeof v === "string" && (PAYERS as readonly string[]).includes(v);

export interface TaxRules {
  /** The income year's first year: 2025 for July 2025 – June 2026. */
  start: number;
  /** Tax-free income, by who is paying. */
  free: Record<Payer, number>;
  /** The slabs above the tax-free limit: so much at a rate, the last one open-ended (null). */
  slabs: { size: number | null; rate: number }[];
  /** Salary income left out: a share of it, at most so much. */
  salaryFree: { share: number; cap: number };
  /** The rebate for investing: the least of so much of taxable income, of what was invested, and a cap. */
  rebate: { ofIncome: number; ofInvest: number; cap: number };
  /** At least this much tax once income is over the tax-free limit; less for a first return. */
  minimum: number;
  firstMinimum: number;
  /** A DPS counts towards the rebate up to this much a year. */
  dpsCap: number;
}

const FINANCE_ACT_2026: Omit<TaxRules, "start"> = {
  free: { general: 400_000, woman: 450_000, disabled: 525_000, fighter: 550_000 },
  slabs: [
    { size: 300_000, rate: 0.1 },
    { size: 400_000, rate: 0.15 },
    { size: 500_000, rate: 0.2 },
    { size: 2_000_000, rate: 0.25 },
    { size: null, rate: 0.3 },
  ],
  salaryFree: { share: 1 / 3, cap: 500_000 },
  rebate: { ofIncome: 0.03, ofInvest: 0.1, cap: 750_000 },
  minimum: 5_000,
  firstMinimum: 1_000,
  dpsCap: 120_000,
};

/** The income years these rules are known for (tax years 2026-27 and 2027-28). */
export const RULES: TaxRules[] = [
  { start: 2025, ...FINANCE_ACT_2026 },
  { start: 2026, ...FINANCE_ACT_2026 },
];

/** The rules for an income year: the nearest known when it isn't one of them. */
export function rulesFor(start: number): TaxRules {
  return RULES.find((r) => r.start === start) ?? (start < RULES[0].start ? RULES[0] : RULES[RULES.length - 1]);
}

/** The income year a day falls in: its first year, first day and last day. */
export function incomeYearOf(date: string): { start: number; from: string; to: string } {
  const y = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= 7 ? y : y - 1;
  return { start, from: `${start}-07-01`, to: `${start + 1}-06-30` };
}

const DAY = 86_400_000;
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY) + 1;

/**
 * What a sum so far comes to over the whole income year, at the same pace: the share of the year
 * gone by, and the sum grown by it. Over (or before) the year, as it is.
 */
export function wholeYear(sum: number, from: string, to: string, today: string): { share: number; sum: number } {
  if (today >= to) return { share: 1, sum };
  if (today < from) return { share: 0, sum };
  const share = days(from, today) / days(from, to);
  return { share, sum: Math.round(sum / share) };
}

export interface TaxInput {
  salary: number;
  /** Other taxable income. */
  other: number;
  /** What was invested in things that earn the rebate. */
  invest: number;
  payer: Payer;
  /** The first return ever: a smaller minimum. */
  first: boolean;
  /** Tax already taken at source or paid in advance. */
  paid: number;
}

export interface TaxResult {
  income: number;
  salaryFree: number;
  taxable: number;
  free: number;
  /** Each slab used: how much income fell in it, at what rate, and its tax. */
  slabs: { amount: number; rate: number; tax: number }[];
  /** Tax on the slabs, before the rebate. */
  gross: number;
  rebate: number;
  /** The minimum tax, when it was more than the tax worked out. */
  minimum: number | null;
  tax: number;
  paid: number;
  /** Still to pay (0 when more was paid). */
  left: number;
  /** More to invest for the whole rebate, and the tax it would save; 0 when there is nothing to gain. */
  investMore: number;
  saves: number;
}

const taka = (n: number) => Math.max(0, Math.round(n));

/** The tax on an income year's income under its rules. */
export function taxFor(input: TaxInput, rules: TaxRules): TaxResult {
  const salary = taka(input.salary);
  const other = taka(input.other);
  const income = salary + other;
  const salaryFree = taka(Math.min(salary * rules.salaryFree.share, rules.salaryFree.cap));
  const taxable = income - salaryFree;
  const free = rules.free[input.payer];

  const slabs: TaxResult["slabs"] = [];
  let rest = Math.max(0, taxable - free);
  for (const s of rules.slabs) {
    if (rest <= 0) break;
    const amount = s.size === null ? rest : Math.min(rest, s.size);
    slabs.push({ amount, rate: s.rate, tax: Math.round(amount * s.rate) });
    rest -= amount;
  }
  const gross = slabs.reduce((sum, s) => sum + s.tax, 0);

  const invest = taka(input.invest);
  const fullRebate = Math.min(taxable * rules.rebate.ofIncome, rules.rebate.cap);
  const rebate = taka(Math.min(fullRebate, invest * rules.rebate.ofInvest, gross));
  const worked = gross - rebate;
  const over = taxable > free;
  const least = input.first ? rules.firstMinimum : rules.minimum;
  const minimum = over && worked < least ? least : null;
  const tax = over ? Math.max(worked, least) : 0;
  const paid = taka(input.paid);

  // What a full rebate would save, as long as the tax is above the minimum.
  const most = taka(Math.min(fullRebate, gross));
  const saves = over ? Math.max(0, Math.min(most - rebate, Math.max(0, worked - least))) : 0;
  const investMore = saves > 0 ? Math.max(0, Math.ceil((rebate + saves) / rules.rebate.ofInvest) - invest) : 0;

  return { income, salaryFree, taxable, free, slabs, gross, rebate, minimum, tax, paid, left: Math.max(0, tax - paid), investMore, saves };
}

/**
 * Income categories counted as taxable at first (the user can change it): not gifts, refunds,
 * bank profit (taxed at source) or remittances (free of tax).
 */
export const NOT_TAXED_AT_FIRST = new Set(["উপহার", "ফেরত ও ক্যাশব্যাক", "মুনাফা ও সুদ", "রেমিট্যান্স"]);

/**
 * What a year's savings schemes put towards the rebate: a DPS's installments in the year (up to
 * `dpsCap` in all) and sanchayapatra bought in it. An FDR does not count.
 */
export function schemeInvestment(
  deposits: { kind: string; amount: number; start: string; months: number; closed: boolean }[],
  from: string,
  to: string,
  rules: TaxRules,
): number {
  let dps = 0;
  let sanchay = 0;
  for (const d of deposits) {
    if (d.kind === "dps") {
      for (let k = 0; k < d.months; k++) {
        const date = addMonths(d.start, k);
        if (date > to) break;
        if (date >= from) dps += d.amount;
      }
    } else if (d.kind === "sanchay" && d.start >= from && d.start <= to) sanchay += d.amount;
  }
  return Math.round(Math.min(dps, rules.dpsCap) + sanchay);
}

