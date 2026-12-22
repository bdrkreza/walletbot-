import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { priceBook, priceNote, type Purchase } from "@/lib/prices";

describe("what the AI said about a thing bought (priceNote)", () => {
  test("put in a base unit", () => {
    assert.deepEqual(priceNote("চাল", 5, "kg"), { item: "চাল", qty: 5, unit: "kg" });
    assert.deepEqual(priceNote("রসুন", 500, "g"), { item: "রসুন", qty: 0.5, unit: "kg" });
    assert.deepEqual(priceNote("সয়াবিন তেল", 2, "l"), { item: "সয়াবিন তেল", qty: 2, unit: "l" });
    assert.deepEqual(priceNote("দুধ", 500, "ml"), { item: "দুধ", qty: 0.5, unit: "l" });
    assert.deepEqual(priceNote("ডিম", 2, "hali"), { item: "ডিম", qty: 8, unit: "pc" });
    assert.deepEqual(priceNote("ডিম", 1, "dozen"), { item: "ডিম", qty: 12, unit: "pc" });
  });

  test("the name tidied", () => {
    assert.equal(priceNote("  সয়াবিন   তেল ", 1, "l")?.item, "সয়াবিন তেল");
  });

  test("nothing when it isn't one thing with a quantity", () => {
    assert.equal(priceNote("", 5, "kg"), null);
    assert.equal(priceNote("চাল", 0, "kg"), null);
    assert.equal(priceNote("চাল", -2, "kg"), null);
    assert.equal(priceNote("চাল", 5, ""), null);
    assert.equal(priceNote("চাল", 5, "bosta"), null);
    assert.equal(priceNote("চাল", Number.NaN, "kg"), null);
    assert.equal(priceNote(null, 5, "kg"), null);
  });
});

const buy = (item: string, qty: number, unit: Purchase["unit"], amount: number, date: string): Purchase => ({ item, qty, unit, amount, date, note: null });

describe("the price book (priceBook)", () => {
  test("price a kilo, newest first, with the change from the time before", () => {
    const [rice] = priceBook([buy("চাল", 5, "kg", 400, "2026-11-01"), buy("চাল", 5, "kg", 420, "2026-12-01")]);
    assert.equal(rice.unit, "kg");
    assert.deepEqual(rice.points.map((p) => p.price), [84, 80]);
    assert.equal(rice.latest.price, 84);
    assert.equal(rice.before?.price, 80);
    assert.equal(rice.change, 5);
    assert.equal(rice.low, 80);
    assert.equal(rice.high, 84);
  });

  test("eggs by the hali", () => {
    const [eggs] = priceBook([buy("ডিম", 8, "pc", 100, "2026-12-01")]);
    assert.equal(eggs.unit, "hali");
    assert.equal(eggs.latest.price, 50);
    assert.equal(eggs.latest.qty, 2);
  });

  test("other things by the piece", () => {
    const [p] = priceBook([buy("লাউ", 2, "pc", 120, "2026-12-01")]);
    assert.equal(p.unit, "pc");
    assert.equal(p.latest.price, 60);
  });

  test("one thing however its name was written; the name as last written", () => {
    const book = priceBook([buy("সয়াবিন তেল", 1, "l", 190, "2026-11-01"), buy(" সয়াবিন  তেল", 2, "l", 380, "2026-12-01")]);
    assert.equal(book.length, 1);
    assert.equal(book[0].points.length, 2);
    assert.equal(book[0].change, 0);
  });

  test("bought once: no change to show", () => {
    const [p] = priceBook([buy("চাল", 5, "kg", 400, "2026-12-01")]);
    assert.equal(p.before, null);
    assert.equal(p.change, null);
  });

  test("most recently bought first", () => {
    const book = priceBook([buy("চাল", 5, "kg", 400, "2026-11-01"), buy("ডাল", 1, "kg", 140, "2026-12-05"), buy("আলু", 3, "kg", 150, "2026-12-03")]);
    assert.deepEqual(book.map((b) => b.item), ["ডাল", "আলু", "চাল"]);
  });

  test("a price to the paisa", () => {
    const [p] = priceBook([buy("চাল", 3, "kg", 250, "2026-12-01")]);
    assert.equal(p.latest.price, 83.33);
  });

  test("a purchase with no quantity or amount is left out", () => {
    assert.deepEqual(priceBook([buy("চাল", 0, "kg", 400, "2026-12-01"), buy("ডাল", 1, "kg", 0, "2026-12-01")]), []);
  });
});
