import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPeople, ME, onTrip, tripRows, tripSplit, tripSummary, tripTag, withoutTag, withTag } from "../src/lib/trip";

test("a tag made from the trip's name", () => {
  assert.equal(tripTag("Cox's Bazar 2027"), "coxs_bazar_2027");
  assert.equal(tripTag("  সিলেট  ভ্রমণ "), "সিলেট_ভ্রমণ");
  assert.equal(tripTag("!!!"), "trip");
  assert.equal(tripTag("a".repeat(50)).length, 30);
});

test("the tag is added once, and fits in 100 letters", () => {
  assert.equal(withTag("", "cox"), "#cox");
  assert.equal(withTag("হোটেল", "cox"), "হোটেল #cox");
  assert.equal(withTag("হোটেল #Cox", "cox"), "হোটেল #Cox");
  const long = withTag("x".repeat(100), "cox");
  assert.equal(long.length, 100);
  assert.ok(long.endsWith(" #cox"));
});

test("the tag is taken off, and only that tag", () => {
  assert.equal(withoutTag("হোটেল #cox", "cox"), "হোটেল");
  assert.equal(withoutTag("#cox বাস #ঈদ", "cox"), "বাস #ঈদ");
  assert.equal(withoutTag("হোটেল #coxbazar", "cox"), "হোটেল #coxbazar");
});

test("a new expense goes on the trip from its first day", () => {
  assert.equal(onTrip({ start: "2027-01-10" }, "2027-01-09"), false);
  assert.equal(onTrip({ start: "2027-01-10" }, "2027-01-10"), true);
  assert.equal(onTrip(null, "2027-01-10"), false);
});

test("the trip's entries: its tag, its days, expenses only", () => {
  const rows = [
    { kind: "expense", note: "বাস #cox", occurred_on: "2027-01-10" },
    { kind: "expense", note: "হোটেল #cox", occurred_on: "2027-01-14" },
    { kind: "expense", note: "পুরনো #cox", occurred_on: "2026-01-10" },
    { kind: "income", note: "#cox", occurred_on: "2027-01-11" },
    { kind: "expense", note: "বাজার", occurred_on: "2027-01-11" },
  ];
  assert.equal(tripRows(rows, { tag: "cox", start: "2027-01-10", end: null }).length, 2);
  assert.equal(tripRows(rows, { tag: "cox", start: "2027-01-10", end: "2027-01-12" }).length, 1);
});

test("the trip so far: per day, budget left, by category", () => {
  const s = tripSummary(
    [
      { amount: 1200, category: "যাতায়াত" },
      { amount: 3000, category: "ভ্রমণ" },
      { amount: 800, category: "যাতায়াত" },
    ],
    { start: "2027-01-10", end: null, budget: 10000 },
    "2027-01-13",
  );
  assert.equal(s.spent, 5000);
  assert.equal(s.days, 4);
  assert.equal(s.perDay, 1250);
  assert.equal(s.left, 5000);
  assert.deepEqual(s.byCategory[0], { name: "ভ্রমণ", amount: 3000 });
  assert.equal(s.byCategory[1].amount, 2000);
  // Not begun yet: one day, not none.
  assert.equal(tripSummary([], { start: "2027-02-01", end: null, budget: null }, "2027-01-13").days, 1);
});

test("split: the user paid it all, the others owe their share", () => {
  const s = tripSplit(9000, [
    { name: "Rahim", paid: 0 },
    { name: "Karim", paid: 0 },
  ]);
  assert.equal(s.total, 9000);
  assert.equal(s.perHead, 3000);
  assert.deepEqual(s.dues.sort((a, b) => a.person.localeCompare(b.person)), [
    { person: "Karim", direction: "lent", amount: 3000 },
    { person: "Rahim", direction: "lent", amount: 3000 },
  ]);
});

test("split: someone else paid more, the user owes them", () => {
  const s = tripSplit(1000, [
    { name: "Rahim", paid: 5000 },
    { name: "Karim", paid: 3000 },
  ]);
  assert.equal(s.perHead, 3000);
  // The user is 2000 behind; Rahim 2000 ahead; Karim even.
  assert.deepEqual(s.dues, [{ person: "Rahim", direction: "borrowed", amount: 2000 }]);
  assert.deepEqual(s.settle, [{ from: ME, to: "Rahim", amount: 2000 }]);
});

test("split: payments between two others are shown, not written as the user's dues", () => {
  const s = tripSplit(3000, [
    { name: "Rahim", paid: 6000 },
    { name: "Karim", paid: 0 },
  ]);
  assert.deepEqual(s.settle, [{ from: "Karim", to: "Rahim", amount: 3000 }]);
  assert.deepEqual(s.dues, []);
});

test("split alone: nobody to settle with", () => {
  const s = tripSplit(4000, []);
  assert.equal(s.perHead, 4000);
  assert.deepEqual(s.settle, []);
});

test("people as typed: trimmed, once each, paid not below 0", () => {
  assert.deepEqual(cleanPeople([{ name: " Rahim ", paid: "500" }, { name: "rahim", paid: 1 }, { name: "", paid: 9 }, { name: "Karim", paid: -5 }]), [
    { name: "Rahim", paid: 500 },
    { name: "Karim", paid: 0 },
  ]);
});
