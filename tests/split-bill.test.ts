import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, itemsBill, itemsFor, itemsLine, itemShares, ME, myDues, NO_EXTRAS, roundShares, settle, shares, splitProblem, type SplitItem } from "../src/lib/split-bill";

const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b * 100, 0)) / 100;

test("shared out in whole paisa, adding up exactly", () => {
  assert.deepEqual(allocate(100, [1, 1, 1]), [33.34, 33.33, 33.33]);
  assert.deepEqual(allocate(1000, [2, 1]), [666.67, 333.33]);
  assert.deepEqual(allocate(500, [0, 1]), [0, 500]);
  assert.equal(sum(allocate(1234.56, [3, 2, 7, 1])), 1234.56);
});

test("equal, ratio and typed parts", () => {
  assert.deepEqual(shares({ mode: "equal", total: 1200, keys: [ME, "A", "B", "C"] }), [300, 300, 300, 300]);
  // A family of 3 and one of 2.
  assert.deepEqual(shares({ mode: "ratio", total: 1000, keys: [ME, "A"], weights: [3, 2] }), [600, 400]);
  // Typed: the user takes the rest.
  assert.deepEqual(shares({ mode: "custom", total: 1000, keys: [ME, "A", "B"], typed: [null, 250, 300] }), [450, 250, 300]);
  assert.deepEqual(shares({ mode: "custom", total: 500, keys: [ME, "A"], typed: [null, 700] }), [-200, 700]);
});

test("item by item: shared items split among who had them, extras in proportion", () => {
  const items: SplitItem[] = [
    { id: "1", name: "Biriyani", price: 400, who: [ME] },
    { id: "2", name: "Kacchi", price: 600, who: ["Rahim"] },
    { id: "3", name: "Borhani", price: 200, who: [ME, "Rahim"] },
    // Nobody ticked: everyone.
    { id: "4", name: "Salad", price: 100, who: [] },
  ];
  const extras = { vat: 10, service: 0, tip: 0, discount: 0 };
  const bill = itemsBill(items, extras);
  assert.deepEqual(bill, { subtotal: 1300, vat: 130, service: 0, total: 1430 });
  // Me: 400 + 100 + 50 = 550; Rahim: 600 + 100 + 50 = 750; with 10% on each.
  assert.deepEqual(itemShares([ME, "Rahim"], items, extras), [605, 825]);
  const withTip = itemShares([ME, "rahim "], items, { vat: 0, service: 0, tip: 130, discount: 0 });
  assert.equal(sum(withTip), 1430);
  assert.deepEqual(itemShares([ME, "Rahim"], items, { ...NO_EXTRAS, discount: 1300 }), [0, 0]);
});

test("rounding the others' parts, the user taking the difference", () => {
  const keys = [ME, "A", "B"];
  assert.deepEqual(roundShares(keys, [333.34, 333.33, 333.33], 10), [340, 330, 330]);
  assert.deepEqual(roundShares(keys, [333.34, 333.33, 333.33], 5), [330, 335, 335]);
  // Not when the user isn't sharing in it.
  assert.deepEqual(roundShares(["A", "B"], [333.33, 666.67], 10), [333.33, 666.67]);
});

test("who pays whom: the user paid all", () => {
  const t = settle([
    { key: ME, share: 300, paid: 1200 },
    { key: "A", share: 300, paid: 0 },
    { key: "B", share: 300, paid: 0 },
    { key: "C", share: 300, paid: 0 },
  ]);
  assert.deepEqual(myDues(t).map((d) => [d.name, d.direction, d.amount]).sort(), [["A", "lent", 300], ["B", "lent", 300], ["C", "lent", 300]]);
});

test("who pays whom: someone else paid, and several paid", () => {
  const other = settle([
    { key: ME, share: 400, paid: 0 },
    { key: "A", share: 400, paid: 1200 },
    { key: "B", share: 400, paid: 0 },
  ]);
  assert.deepEqual(myDues(other), [{ name: "A", direction: "borrowed", amount: 400 }]);
  assert.equal(other.length, 2);

  const several = settle([
    { key: ME, share: 400, paid: 800 },
    { key: "A", share: 400, paid: 400 },
    { key: "B", share: 400, paid: 0 },
  ]);
  assert.deepEqual(several, [{ from: "B", to: ME, amount: 400 }]);
});

test("what keeps a split from being saved", () => {
  assert.equal(splitProblem(0, []), "total");
  assert.equal(splitProblem(100, [{ key: ME, share: 100, paid: 100 }]), "people");
  assert.equal(splitProblem(100, [{ key: ME, share: 50, paid: 100 }, { key: "A", share: 40, paid: 0 }]), "parts");
  assert.equal(splitProblem(100, [{ key: ME, share: 50, paid: 90 }, { key: "A", share: 50, paid: 0 }]), "paid");
  assert.equal(splitProblem(100, [{ key: ME, share: 0, paid: 0 }, { key: "A", share: 100, paid: 100 }]), "nothing");
  assert.equal(splitProblem(100, [{ key: ME, share: 50, paid: 100 }, { key: "A", share: 50, paid: 0 }]), null);
});

test("who had what: ticked items, and items everyone shares", () => {
  const items: SplitItem[] = [
    { id: "1", name: "বিরিয়ানি", price: 600, who: [] },
    { id: "2", name: "বোরহানি", price: 120, who: ["A"] },
    { id: "3", name: "ফিরনি", price: 80, who: [ME, "a "] },
    { id: "4", name: "", price: 50, who: [] },
  ];
  const keys = [ME, "A", "B"];
  assert.deepEqual(itemsFor("A", keys, items), [
    { name: "বিরিয়ানি", price: 600, with: 3 },
    { name: "বোরহানি", price: 120, with: 1 },
    { name: "ফিরনি", price: 80, with: 2 },
  ]);
  assert.deepEqual(itemsFor("B", keys, items).map((h) => h.name), ["বিরিয়ানি"]);
  assert.deepEqual(itemsFor("C", keys, items), []);
  assert.equal(itemsLine(itemsFor("A", keys, items), "(ভাগে)", 100), "বিরিয়ানি (ভাগে), বোরহানি, ফিরনি (ভাগে)");
  assert.equal(itemsLine(itemsFor("A", keys, items), "(ভাগে)", "বিরিয়ানি (ভাগে), বোরহানি".length), "বিরিয়ানি (ভাগে), বোরহানি…");
});
