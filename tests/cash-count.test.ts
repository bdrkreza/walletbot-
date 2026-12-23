import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cashGap, countTotal, fixEntry } from "@/lib/cash-count";

describe("countTotal", () => {
  it("adds the notes and the loose change", () => {
    assert.equal(countTotal({ 1000: 2, 500: 3, 100: 4, 20: 1, 2: 3 }, 7), 2000 + 1500 + 400 + 20 + 6 + 7);
  });
  it("leaves out counts that don't read right", () => {
    assert.equal(countTotal({ 1000: -1, 500: 1.7, 100: Number.NaN, 50: 2 }, -5), 500 + 100);
  });
  it("ignores notes that don't exist", () => {
    assert.equal(countTotal({ 3: 10, 100: 1 }), 100);
  });
});

describe("cashGap", () => {
  it("matches when under a taka apart", () => {
    assert.deepEqual(cashGap(1500.4, 1500), { state: "match", gap: 0 });
  });
  it("is short when less was counted", () => {
    assert.deepEqual(cashGap(1200, 1500), { state: "short", gap: 300 });
  });
  it("is over when more was counted", () => {
    assert.deepEqual(cashGap(1750.5, 1500), { state: "over", gap: 250.5 });
  });
  it("works against an app balance below zero", () => {
    assert.deepEqual(cashGap(100, -50), { state: "over", gap: 150 });
  });
});

describe("fixEntry", () => {
  it("writes what's missing as spent and what's extra as come in", () => {
    assert.deepEqual(fixEntry({ state: "short", gap: 300 }), { kind: "expense", amount: 300, category: "অন্যান্য" });
    assert.deepEqual(fixEntry({ state: "over", gap: 50 }), { kind: "income", amount: 50, category: "অন্যান্য আয়" });
    assert.equal(fixEntry({ state: "match", gap: 0 }), null);
  });
});
