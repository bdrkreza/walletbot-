import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { billFor, energyCost, monthUse, SETUP, TARIFF, unitsFor, type Reading } from "@/lib/power";

describe("energyCost", () => {
  it("charges every unit at the lifeline rate up to 50", () => {
    assert.equal(energyCost(50), 231.5);
    assert.equal(energyCost(0), 0);
  });
  it("charges each step's units at its own rate past 50", () => {
    assert.equal(energyCost(51), 268.26);
    assert.equal(energyCost(200), 1457);
    assert.equal(energyCost(350), 75 * 5.26 + 125 * 8.5 + 100 * 9.1 + 50 * 9.62);
    assert.equal(energyCost(700), 75 * 5.26 + 125 * 8.5 + 100 * 9.1 + 100 * 9.62 + 200 * 15.01 + 100 * 17.35);
  });
  it("follows a changed tariff", () => {
    assert.equal(energyCost(100, { ...TARIFF, steps: [{ upTo: null, rate: 10 }] }), 1000);
  });
});

describe("billFor", () => {
  it("adds the demand charge, VAT on both, and the rent", () => {
    const b = billFor(200, { ...SETUP, load: 2, rent: 40 });
    assert.deepEqual(b, { energy: 1457, demand: 84, vat: 77.05, rent: 40, total: 1658.05 });
  });
});

describe("unitsFor", () => {
  it("finds how many units a recharge buys", () => {
    const taka = billFor(200).total;
    const u = unitsFor(taka);
    assert.ok(Math.abs(u - 200) <= 0.1, String(u));
    assert.ok(billFor(u).total <= taka);
  });
  it("buys nothing when the fixed charges eat it", () => {
    assert.equal(unitsFor(50), 0);
  });
});

const r = (on: string, reading: number): Reading => ({ id: on, on, reading });

describe("monthUse", () => {
  it("works out the month from a reading before it began", () => {
    const u = monthUse([r("2026-11-26", 1000), r("2026-12-16", 1100)], "2026-12-20")!;
    assert.equal(u.perDay, 5);
    assert.equal(u.used, 75);
    assert.equal(u.projected, 155);
  });
  it("uses this month's readings when there is none before", () => {
    const u = monthUse([r("2026-12-05", 2000), r("2026-12-15", 2040)], "2026-12-15")!;
    assert.equal(u.perDay, 4);
    assert.equal(u.used, 56);
    assert.equal(u.projected, 124);
  });
  it("needs two readings a day apart, going up", () => {
    assert.equal(monthUse([r("2026-12-05", 2000)], "2026-12-10"), null);
    assert.equal(monthUse([r("2026-12-05", 2000), r("2026-12-05", 2010)], "2026-12-10"), null);
    assert.equal(monthUse([r("2026-12-01", 2000), r("2026-12-09", 10)], "2026-12-10"), null);
  });
  it("leaves out readings after today", () => {
    assert.equal(monthUse([r("2026-12-01", 0), r("2026-12-30", 100)], "2026-12-10"), null);
  });
});
