/**
 * What a loan really costs (/emi/compare). A "flat" rate is worked on the whole sum for the whole
 * time, though less is owed with every installment, so flat 12% costs about what 21% does at a
 * bank. Each offer is turned into the rate a bank would quote for the same installments (the
 * reducing-balance rate, with the fee taken from what is received), so different offers can be
 * set side by side. Pure, so the screen and the tests work it out the same way.
 */

export type LoanMethod = "flat" | "reducing" | "installment";
export const LOAN_METHODS: readonly LoanMethod[] = ["flat", "reducing", "installment"];

export interface LoanOffer {
  /** The sum lent. */
  amount: number;
  /** How many installments. */
  count: number;
  /** Installments a year: 12 monthly, 52 weekly. */
  perYear: number;
  method: LoanMethod;
  /** Yearly rate in percent: flat or reducing. */
  rate: number;
  /** The installment, when it is known instead of a rate. */
  installment: number;
  /** Fees paid at the start (processing, insurance, a form), in taka. */
  fee: number;
}

export interface LoanCost {
  /** Each installment. */
  installment: number;
  /** All installments together. */
  repaid: number;
  /** What it costs beyond the sum lent: interest and fees. */
  cost: number;
  /** The yearly rate a bank would quote for the same (reducing balance, fee counted), in percent. */
  apr: number;
  /** The same, compounded over a year, in percent. */
  effective: number;
  /** How long, in months. */
  months: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The installment of a loan whose interest is on what is still owed. */
export function reducingInstallment(amount: number, count: number, perYear: number, rate: number): number {
  const i = rate / 100 / perYear;
  if (i === 0) return amount / count;
  return (amount * i) / (1 - (1 + i) ** -count);
}

/** The installment of a flat-rate loan: the interest on the whole sum for the whole time, shared out. */
export function flatInstallment(amount: number, count: number, perYear: number, rate: number): number {
  return (amount + amount * (rate / 100) * (count / perYear)) / count;
}

/** What the installments are worth today at `i` a period. */
const worth = (pay: number, count: number, i: number) => (i === 0 ? pay * count : (pay * (1 - (1 + i) ** -count)) / i);

/**
 * The rate per period at which `count` installments of `pay` are worth `got` today: found by
 * halving, since worth falls as the rate rises. Null when the installments don't even pay back
 * what was received (no real cost to work out).
 */
function periodRate(got: number, pay: number, count: number): number | null {
  if (pay * count < got - 0.005) return null;
  let lo = 0;
  let hi = 1;
  while (worth(pay, count, hi) > got && hi < 1e6) hi *= 2;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (worth(pay, count, mid) > got) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Whether an offer has what is needed to work it out. */
export function complete(o: LoanOffer): boolean {
  if (!(o.amount > 0 && o.count >= 1 && o.count <= 1000 && o.perYear > 0 && o.fee >= 0 && o.fee < o.amount)) return false;
  return o.method === "installment" ? o.installment > 0 : o.rate >= 0 && o.rate < 1000;
}

/** What an offer costs, or null when it is not filled in enough (or pays back less than lent). */
export function loanCost(o: LoanOffer): LoanCost | null {
  if (!complete(o)) return null;
  const pay =
    o.method === "installment" ? o.installment : o.method === "flat" ? flatInstallment(o.amount, o.count, o.perYear, o.rate) : reducingInstallment(o.amount, o.count, o.perYear, o.rate);
  const i = periodRate(o.amount - o.fee, pay, o.count);
  if (i === null) return null;
  const repaid = pay * o.count;
  return {
    installment: round2(pay),
    repaid: round2(repaid),
    cost: round2(repaid - o.amount + o.fee),
    apr: round2(i * o.perYear * 100),
    effective: round2(((1 + i) ** o.perYear - 1) * 100),
    months: Math.round((o.count / o.perYear) * 12),
  };
}

/** The cheapest of the offers worked out, by the bank's rate; null with fewer than two. */
export function cheapest(costs: (LoanCost | null)[]): number | null {
  let best: number | null = null;
  let seen = 0;
  costs.forEach((c, k) => {
    if (!c) return;
    seen++;
    if (best === null || c.apr < costs[best]!.apr) best = k;
  });
  return seen >= 2 ? best : null;
}
