import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { aiLines, insightFacts, plainLines, weekOf, type SpendRow } from "@/lib/insights";
import { t } from "./helpers";

const spend = (date: string, category: string, amount: number): SpendRow => ({ date, category, amount });

describe("the week the advice belongs to", () => {
  test("starts on Saturday", () => {
    assert.equal(weekOf("2026-12-19"), "2026-12-19"); // a Saturday
    assert.equal(weekOf("2026-12-22"), "2026-12-19"); // Tuesday
    assert.equal(weekOf("2026-12-25"), "2026-12-19"); // Friday
    assert.equal(weekOf("2026-12-26"), "2026-12-26"); // the next Saturday
  });
});

describe("the figures (insightFacts)", () => {
  const today = "2026-12-22";
  const rows = [
    // The last 30 days: eating out up, transport down.
    spend("2026-12-20", "বাইরে খাওয়া", 2000),
    spend("2026-12-05", "বাইরে খাওয়া", 2000),
    spend("2026-12-10", "যাতায়াত", 500),
    spend("2026-12-21", "বাজার", 3000),
    // The 30 before.
    spend("2026-11-10", "বাইরে খাওয়া", 2000),
    spend("2026-11-01", "যাতায়াত", 1500),
    spend("2026-11-05", "বাজার", 3000),
    // Older than 60 days: left out.
    spend("2026-10-01", "বাজার", 99999),
  ];
  const f = insightFacts(rows, today, 10000);

  test("30 days against the 30 before", () => {
    assert.deepEqual(f.thirty, { now: 7500, before: 6500 });
    assert.equal(f.count, 4);
  });

  test("the categories that moved, with their change", () => {
    const eat = f.categories.find((c) => c.category === "বাইরে খাওয়া")!;
    assert.deepEqual(eat, { category: "বাইরে খাওয়া", now: 4000, before: 2000, change: 100 });
    const ride = f.categories.find((c) => c.category === "যাতায়াত")!;
    assert.equal(ride.change, -67);
  });

  test("this week against an ordinary week", () => {
    // 20 and 21 December are in the last 7 days; 24 Nov – 15 Dec holds 5 and 10 December.
    assert.deepEqual(f.week, { now: 5000, usual: 625 });
  });

  test("this month's budget: what is left and per day", () => {
    assert.deepEqual(f.budget, { monthly: 10000, spent: 7500, left: 2500, daysLeft: 10, perDay: 250 });
  });

  test("no budget, none shown", () => {
    assert.equal(insightFacts(rows, today, null).budget, null);
  });
});

describe("the advice without the AI (plainLines)", () => {
  test("what rose, what fell, the week, the budget: at most three", () => {
    const lines = plainLines(
      insightFacts([spend("2026-12-20", "বাইরে খাওয়া", 4000), spend("2026-11-10", "বাইরে খাওয়া", 2000), spend("2026-12-10", "যাতায়াত", 500), spend("2026-11-01", "যাতায়াত", 1500)], "2026-12-22", 10000),
      t,
      "en",
    );
    assert.equal(lines.length, 3);
    assert.match(lines[0], /100% more/);
    assert.match(lines[1], /down 67%/);
    assert.match(lines[2], /this week/);
  });

  test("nothing moved: one line on the 30 days", () => {
    const lines = plainLines(insightFacts([spend("2026-12-20", "বাজার", 1000), spend("2026-11-10", "বাজার", 1000)], "2026-12-22", null), t, "en");
    assert.deepEqual(lines, ["৳ 1,000 spent in the last 30 days, the same as the 30 before."]);
  });
});

describe("the AI's answer (aiLines)", () => {
  test("bullets cleaned, at most three, too short ones left out", () => {
    assert.deepEqual(aiLines("• **খাবারে** বেশি খরচ হচ্ছে, সপ্তাহে একদিন কম বাইরে খান।\n- রিকশার খরচ কমেছে, ভালো।\n\n* ok\n• তিন\n• বাজেটে ২৫০০ টাকা বাকি আছে, দিনে ২৫০ করে চলুন।\n• চার নম্বর লাইন যা বাদ যাবে।"), [
      "খাবারে বেশি খরচ হচ্ছে, সপ্তাহে একদিন কম বাইরে খান।",
      "রিকশার খরচ কমেছে, ভালো।",
      "বাজেটে ২৫০০ টাকা বাকি আছে, দিনে ২৫০ করে চলুন।",
    ]);
  });
});
