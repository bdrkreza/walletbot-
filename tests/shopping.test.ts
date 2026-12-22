import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Purchase } from "@/lib/prices";
import { estimate, listEstimate, listText, parseItem, suggestions, unitPrices, type ShoppingItem } from "@/lib/shopping";

const item = (name: string, qty: number | null = null, unit: ShoppingItem["unit"] = null, done = false): ShoppingItem => ({
  id: name,
  name,
  qty,
  unit,
  done,
  amount: null,
  tx: null,
});

describe("reading a line (parseItem)", () => {
  it("takes the quantity after the name", () => {
    assert.deepEqual(parseItem("চাল ৫ কেজি"), { name: "চাল", qty: 5, unit: "kg" });
  });
  it("takes it before the name", () => {
    assert.deepEqual(parseItem("২ হালি ডিম"), { name: "ডিম", qty: 2, unit: "hali" });
  });
  it("reads words for halves and a number stuck to its unit", () => {
    assert.deepEqual(parseItem("আধা কেজি কাঁচা মরিচ"), { name: "কাঁচা মরিচ", qty: 0.5, unit: "kg" });
    assert.deepEqual(parseItem("দেড় লিটার দুধ"), { name: "দুধ", qty: 1.5, unit: "l" });
    assert.deepEqual(parseItem("rice 5kg"), { name: "rice", qty: 5, unit: "kg" });
    assert.deepEqual(parseItem("পেঁয়াজ 500 গ্রাম"), { name: "পেঁয়াজ", qty: 500, unit: "g" });
  });
  it("keeps a line with no quantity as a name", () => {
    assert.deepEqual(parseItem("  সাবান   "), { name: "সাবান", qty: null, unit: null });
    assert.deepEqual(parseItem("৫ কেজি"), { name: "৫ কেজি", qty: null, unit: null });
  });
});

const bought: Purchase[] = [
  { item: "চাল", qty: 5, unit: "kg", amount: 420, date: "2026-12-01", note: null },
  { item: "চাল", qty: 5, unit: "kg", amount: 400, date: "2026-11-01", note: null },
  { item: "ডিম", qty: 12, unit: "pc", amount: 150, date: "2026-12-10", note: null },
  { item: "সয়াবিন তেল", qty: 1, unit: "l", amount: 190, date: "2026-12-05", note: null },
];
const prices = unitPrices(bought);

describe("what the list should cost", () => {
  it("uses the latest price, in the item's own unit", () => {
    assert.equal(estimate(item("চাল", 10, "kg"), prices), 840);
    assert.equal(estimate(item("চাল", 500, "g"), prices), 42);
    // ৳150 for 12: ৳12.5 an egg, ৳50 a hali.
    assert.equal(estimate(item("ডিম", 2, "hali"), prices), 100);
    assert.equal(estimate(item("ডিম", 1, "dozen"), prices), 150);
  });
  it("knows nothing for a thing never bought, a unit of another kind, or no quantity", () => {
    assert.equal(estimate(item("ডাল", 1, "kg"), prices), null);
    assert.equal(estimate(item("চাল", 1, "l"), prices), null);
    assert.equal(estimate(item("চাল"), prices), null);
  });
  it("adds up what is still to buy", () => {
    const list = [item("চাল", 5, "kg"), item("সাবান"), item("সয়াবিন তেল", 2, "l"), item("ডিম", 1, "hali", true)];
    assert.deepEqual(listEstimate(list, prices), { total: 420 + 380, unknown: 1 });
  });
});

describe("the list's extras", () => {
  it("offers things bought before that are not on the list", () => {
    assert.deepEqual(suggestions(prices, [item("চাল", 5, "kg")]), ["ডিম", "সয়াবিন তেল"]);
  });
  it("writes the list to send, leaving out what is bought", () => {
    const text = listText([item("চাল", 5, "kg"), item("সাবান"), item("ডিম", 1, "hali", true)], "বাজারের তালিকা", (i) => `${i.qty} ${i.unit}`);
    assert.equal(text, "বাজারের তালিকা\n• চাল 5 kg\n• সাবান");
  });
});
