import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cheapest, flatInstallment, loanCost, reducingInstallment, type LoanOffer } from "@/lib/loan";

const offer = (fields: Partial<LoanOffer>): LoanOffer => ({ amount: 100_000, count: 12, perYear: 12, method: "flat", rate: 12, installment: 0, fee: 0, ...fields });
const near = (a: number, b: number, by = 0.05) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);

describe("installments", () => {
  it("flat: the interest on the whole sum for the whole time, shared out", () => {
    // 100,000 + 12,000 over 12 months.
    near(flatInstallment(100_000, 12, 12, 12), 9333.33, 0.01);
  });

  it("reducing: the bank's installment", () => {
    near(reducingInstallment(100_000, 12, 12, 12), 8884.88, 0.01);
    assert.equal(reducingInstallment(1200, 12, 12, 0), 100);
  });
});

describe("loanCost", () => {
  it("shows flat 12% for a year as about 21.5% at a bank", () => {
    const c = loanCost(offer({}))!;
    assert.equal(c.installment, 9333.33);
    assert.equal(c.repaid, 112_000);
    assert.equal(c.cost, 12_000);
    near(c.apr, 21.46, 0.05);
    assert.equal(c.months, 12);
  });

  it("gives a reducing rate back as it is", () => {
    const c = loanCost(offer({ method: "reducing", rate: 18 }))!;
    near(c.apr, 18, 0.01);
    near(c.effective, 19.56, 0.01);
  });

  it("works from a known installment", () => {
    near(loanCost(offer({ method: "installment", installment: 9333.33 }))!.apr, 21.46, 0.05);
  });

  it("counts the fee: less received for the same installments", () => {
    const plain = loanCost(offer({ method: "reducing", rate: 12 }))!;
    const fee = loanCost(offer({ method: "reducing", rate: 12, fee: 2000 }))!;
    assert.ok(fee.apr > plain.apr + 3);
    assert.equal(fee.cost, plain.cost + 2000);
  });

  it("works weekly", () => {
    // An NGO's 46 weekly installments, flat 12%: 46 weeks is under a year.
    const c = loanCost(offer({ count: 46, perYear: 52 }))!;
    near(c.installment, (100_000 + 100_000 * 0.12 * (46 / 52)) / 46, 0.01);
    assert.ok(c.apr > 20 && c.apr < 23);
    assert.equal(c.months, 11);
  });

  it("is null when not filled in, or paying back less than received", () => {
    assert.equal(loanCost(offer({ amount: 0 })), null);
    assert.equal(loanCost(offer({ count: 0 })), null);
    assert.equal(loanCost(offer({ method: "installment", installment: 0 })), null);
    assert.equal(loanCost(offer({ fee: 100_000 })), null);
    assert.equal(loanCost(offer({ method: "installment", installment: 5000 })), null);
  });

  it("is 0% for no interest and no fee", () => {
    assert.equal(loanCost(offer({ rate: 0 }))!.apr, 0);
  });
});

describe("cheapest", () => {
  it("is the lowest bank rate, once there are two to compare", () => {
    const a = loanCost(offer({}));
    const b = loanCost(offer({ method: "reducing", rate: 18 }));
    assert.equal(cheapest([a, b]), 1);
    assert.equal(cheapest([a, null]), null);
  });
});
