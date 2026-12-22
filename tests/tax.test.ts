import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { incomeYearOf, rulesFor, schemeInvestment, taxFor, wholeYear, type TaxInput } from "@/lib/tax";

const rules = rulesFor(2025);
const input = (fields: Partial<TaxInput>): TaxInput => ({ salary: 0, other: 0, invest: 0, payer: "general", first: false, paid: 0, ...fields });

describe("the income year", () => {
  it("runs July to June", () => {
    assert.deepEqual(incomeYearOf("2026-12-22"), { start: 2026, from: "2026-07-01", to: "2027-06-30" });
    assert.deepEqual(incomeYearOf("2026-06-30"), { start: 2025, from: "2025-07-01", to: "2026-06-30" });
  });
  it("uses the nearest known rules for a year not written in", () => {
    assert.equal(rulesFor(2030).start, 2026);
    assert.equal(rulesFor(2020).start, 2025);
  });
  it("carries a part year at the same pace to the whole", () => {
    const y = wholeYear(100_000, "2026-07-01", "2027-06-30", "2026-12-31");
    assert.equal(Math.round(y.share * 365), 184);
    assert.equal(y.sum, Math.round(100_000 / (184 / 365)));
    assert.deepEqual(wholeYear(5, "2025-07-01", "2026-06-30", "2026-12-22"), { share: 1, sum: 5 });
  });
});

describe("the tax (taxFor)", () => {
  it("leaves a third of salary out, then taxes the slabs and takes off the rebate", () => {
    const r = taxFor(input({ salary: 1_200_000, invest: 100_000 }), rules);
    assert.equal(r.salaryFree, 400_000);
    assert.equal(r.taxable, 800_000);
    assert.deepEqual(
      r.slabs.map((s) => [s.amount, s.rate, s.tax]),
      [
        [300_000, 0.1, 30_000],
        [100_000, 0.15, 15_000],
      ],
    );
    assert.equal(r.gross, 45_000);
    // The least of 3% of 8 lakh (24,000) and 10% of 1 lakh (10,000).
    assert.equal(r.rebate, 10_000);
    assert.equal(r.tax, 35_000);
    // 2.4 lakh invested would earn the whole 24,000.
    assert.equal(r.investMore, 140_000);
    assert.equal(r.saves, 14_000);
  });

  it("caps the salary left out at 5 lakh", () => {
    assert.equal(taxFor(input({ salary: 3_000_000 }), rules).salaryFree, 500_000);
  });

  it("asks nothing under the tax-free limit, which depends on who pays", () => {
    assert.equal(taxFor(input({ other: 400_000 }), rules).tax, 0);
    assert.equal(taxFor(input({ other: 450_000, payer: "woman" }), rules).tax, 0);
    assert.equal(taxFor(input({ other: 450_000 }), rules).tax, 5_000);
    assert.equal(taxFor(input({ other: 525_000, payer: "disabled" }), rules).tax, 0);
    assert.equal(taxFor(input({ other: 550_000, payer: "fighter" }), rules).tax, 0);
  });

  it("asks at least the minimum once over the limit, less on a first return", () => {
    const small = taxFor(input({ other: 410_000 }), rules);
    assert.equal(small.gross, 1_000);
    assert.equal(small.minimum, 5_000);
    assert.equal(small.tax, 5_000);
    assert.equal(taxFor(input({ other: 410_000, first: true }), rules).tax, 1_000);
  });

  it("offers no investing that would only save below the minimum", () => {
    const r = taxFor(input({ other: 450_000, invest: 100_000 }), rules);
    assert.equal(r.tax, 5_000);
    assert.equal(r.saves, 0);
    assert.equal(r.investMore, 0);
  });

  it("taxes a large income at every slab, and the rebate up to its cap", () => {
    const r = taxFor(input({ other: 5_000_000, invest: 10_000_000 }), rules);
    assert.equal(r.gross, 30_000 + 60_000 + 100_000 + 500_000 + 420_000);
    // 3% of 50 lakh: 1.5 lakh, under the 7.5 lakh cap.
    assert.equal(r.rebate, 150_000);
    assert.equal(r.tax, 1_110_000 - 150_000);
  });

  it("takes off what was paid already", () => {
    const r = taxFor(input({ salary: 1_200_000, paid: 50_000 }), rules);
    assert.equal(r.tax, 45_000);
    assert.equal(r.left, 0);
    assert.equal(taxFor(input({ salary: 1_200_000, paid: 20_000 }), rules).left, 25_000);
  });
});

describe("savings schemes towards the rebate", () => {
  it("counts a DPS's installments in the year, up to its cap, and sanchayapatra bought in it", () => {
    const deposits = [
      { kind: "dps", amount: 15_000, start: "2025-01-10", months: 60, closed: false },
      { kind: "sanchay", amount: 200_000, start: "2025-09-01", months: 60, closed: false },
      { kind: "sanchay", amount: 300_000, start: "2025-06-30", months: 60, closed: false },
      { kind: "fdr", amount: 500_000, start: "2025-08-01", months: 12, closed: false },
    ];
    // 12 installments of 15,000 is 1.8 lakh, counted as 1.2 lakh.
    assert.equal(schemeInvestment(deposits, "2025-07-01", "2026-06-30", rules), 120_000 + 200_000);
  });
  it("counts a DPS started in the year from its start", () => {
    const deposits = [{ kind: "dps", amount: 2_000, start: "2026-04-05", months: 36, closed: false }];
    assert.equal(schemeInvestment(deposits, "2025-07-01", "2026-06-30", rules), 6_000);
  });
});
