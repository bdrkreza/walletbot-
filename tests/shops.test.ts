import { test } from "node:test";
import assert from "node:assert/strict";
import { cheaperAt, cleanShop, periodStart, recentShops, shopTotals } from "../src/lib/shops";

test("a shop's name is tidied and cut", () => {
  assert.equal(cleanShop("  স্বপ্ন   গুলশান "), "স্বপ্ন গুলশান");
  assert.equal(cleanShop(null), "");
  assert.equal(cleanShop("x".repeat(80)).length, 60);
});

test("spending by shop: one shop however it is spelled, most spent first", () => {
  const { shops, named, unnamed } = shopTotals([
    { kind: "expense", amount: 1000, occurred_on: "2026-12-01", shop: "agora", category: "বাজার" },
    { kind: "expense", amount: 500, occurred_on: "2026-12-10", shop: " Agora ", category: "বাজার" },
    { kind: "expense", amount: 300, occurred_on: "2026-12-05", shop: "Agora", category: "খাবার" },
    { kind: "expense", amount: 2500, occurred_on: "2026-12-03", shop: "স্বপ্ন", category: "বাজার" },
    { kind: "expense", amount: 200, occurred_on: "2026-12-03", shop: "", category: "যাতায়াত" },
    { kind: "income", amount: 9999, occurred_on: "2026-12-03", shop: "Agora", category: "বেতন" },
  ]);
  assert.equal(named, 4300);
  assert.equal(unnamed, 200);
  assert.deepEqual(
    shops.map((s) => [s.name, s.spent, s.visits]),
    [
      ["স্বপ্ন", 2500, 1],
      // Named as most recently written.
      ["Agora", 1800, 3],
    ],
  );
  const agora = shops[1];
  assert.equal(agora.avg, 600);
  assert.equal(agora.last, "2026-12-10");
  assert.equal(agora.top, "বাজার");
  assert.ok(Math.abs(agora.share - 1800 / 4300) < 1e-9);
});

test("where it was cheaper: each shop's latest price, the biggest gap first", () => {
  const list = cheaperAt([
    { item: "চাল", qty: 5, unit: "kg", amount: 400, date: "2026-11-01", shop: "স্বপ্ন" },
    { item: "চাল", qty: 5, unit: "kg", amount: 425, date: "2026-12-01", shop: "স্বপ্ন" },
    { item: "চাল", qty: 5, unit: "kg", amount: 375, date: "2026-12-05", shop: "পাড়ার দোকান" },
    { item: "ডিম", qty: 8, unit: "pc", amount: 100, date: "2026-12-05", shop: "স্বপ্ন" },
    { item: "ডিম", qty: 4, unit: "pc", amount: 60, date: "2026-12-06", shop: "পাড়ার দোকান" },
    // Bought at one shop only, or with no shop: not compared.
    { item: "তেল", qty: 1, unit: "l", amount: 190, date: "2026-12-05", shop: "স্বপ্ন" },
    { item: "তেল", qty: 1, unit: "l", amount: 180, date: "2026-12-06", shop: null },
  ]);
  assert.equal(list.length, 2);
  const [first, second] = list;
  // Eggs: 50 a hali against 60, a sixth; rice: 75 a kilo against 85 (the latest), under 12%.
  assert.equal(first.item, "ডিম");
  assert.equal(first.unit, "hali");
  assert.deepEqual(first.shops.map((s) => [s.name, s.price]), [["স্বপ্ন", 50], ["পাড়ার দোকান", 60]]);
  assert.equal(second.item, "চাল");
  assert.deepEqual(second.shops.map((s) => [s.name, s.price, s.times]), [["পাড়ার দোকান", 75, 1], ["স্বপ্ন", 85, 2]]);
  assert.equal(second.gap, 10);
});

test("shops to offer: newest first, each once", () => {
  assert.deepEqual(recentShops(["Agora", "স্বপ্ন", "agora ", "", "Daraz"], 2), ["Agora", "স্বপ্ন"]);
});

test("the periods start on the month's first, three months back, or a year back", () => {
  assert.equal(periodStart("month", "2026-12-23"), "2026-12-01");
  assert.equal(periodStart("three", "2026-12-23"), "2026-10-01");
  assert.equal(periodStart("three", "2027-02-10"), "2026-12-01");
  assert.equal(periodStart("year", "2026-12-23"), "2025-12-24");
});
