import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { grams, metalValue, readRates, splitVori, stale, toVori, zakatMetals } from "@/lib/gold";

describe("weights", () => {
  it("adds vori, ana and rati", () => {
    assert.equal(toVori(1, 8, 0), 1.5);
    assert.equal(toVori(0, 0, 6), 0.0625);
    assert.equal(toVori(2, 4, 3), 2.2813);
  });

  it("splits vori back the way a jeweller says it", () => {
    assert.deepEqual(splitVori(1.5), { vori: 1, ana: 8, rati: 0 });
    assert.deepEqual(splitVori(toVori(2, 4, 3)), { vori: 2, ana: 4, rati: 3 });
    assert.deepEqual(splitVori(0.0625), { vori: 0, ana: 1, rati: 0 });
  });

  it("turns vori into grams", () => {
    assert.equal(grams(1), 11.66);
    assert.equal(grams(7.5), 87.48);
  });
});

describe("value", () => {
  const rates = { "22": 150_000, silver: 2500 };

  it("is weight times the metal's rate", () => {
    assert.equal(metalValue(1.5, "22", rates), 225_000);
    assert.equal(metalValue(2, "silver", rates), 5000);
  });

  it("is null without a rate", () => {
    assert.equal(metalValue(1, "21", rates), null);
  });
});

describe("stale", () => {
  it("asks again after a week", () => {
    assert.equal(stale("2026-12-20", "2026-12-23"), false);
    assert.equal(stale("2026-12-16", "2026-12-23"), true);
    assert.equal(stale(null, "2026-12-23"), true);
  });
});

describe("zakatMetals", () => {
  it("adds gold of mixed karats at an average price, and silver apart", () => {
    const z = zakatMetals(
      [
        { vori: 2, metal: "22" },
        { vori: 1, metal: "18" },
        { vori: 10, metal: "silver" },
        { vori: null, metal: "22" },
        { vori: 1, metal: "21" },
      ],
      { "22": 150_000, "18": 120_000, silver: 2500 },
    );
    // The 21 karat has no rate: left out.
    assert.equal(z.goldVori, 3);
    assert.equal(z.goldPrice, 140_000);
    assert.equal(z.silverVori, 10);
    assert.equal(z.silverPrice, 2500);
  });

  it("is empty with nothing weighed", () => {
    assert.deepEqual(zakatMetals([], {}), { goldVori: 0, goldPrice: null, silverVori: 0, silverPrice: null });
  });
});

describe("readRates", () => {
  it("keeps only sensible prices", () => {
    assert.deepEqual(readRates({ "22": "150000", "21": -1, trad: "x", silver: 2500.556, other: 5 }), { "22": 150_000, silver: 2500.56 });
    assert.deepEqual(readRates(null), {});
  });
});
