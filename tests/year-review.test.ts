import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { offerYear, reviewYear, yearReview, type ReviewRow } from "@/lib/year-review";

const spend = (date: string, amount: number, category = "বাজার", note: string | null = null): ReviewRow => ({ kind: "expense", amount, date, category, note });
const earn = (date: string, amount: number): ReviewRow => ({ kind: "income", amount, date, category: "বেতন", note: null });

describe("which year", () => {
  it("is this one in December, else the last", () => {
    assert.equal(reviewYear("2026-12-23"), 2026);
    assert.equal(reviewYear("2027-01-05"), 2026);
    assert.equal(reviewYear("2027-06-01"), 2026);
  });

  it("is offered on Home from 15 December to 15 January", () => {
    assert.equal(offerYear("2026-12-14"), null);
    assert.equal(offerYear("2026-12-15"), 2026);
    assert.equal(offerYear("2027-01-15"), 2026);
    assert.equal(offerYear("2027-01-16"), null);
    assert.equal(offerYear("2027-07-01"), null);
  });
});

describe("yearReview", () => {
  it("adds up the year and leaves other years out", () => {
    const r = yearReview(2026, [earn("2026-01-01", 50_000), spend("2026-03-01", 10_000), spend("2025-12-31", 999), spend("2027-01-01", 999)], "2027-01-10", "2025-06-01", null);
    assert.equal(r.income, 50_000);
    assert.equal(r.expense, 10_000);
    assert.equal(r.saved, 40_000);
    assert.equal(r.rate, 80);
    assert.equal(r.entries, 2);
    assert.equal(r.until, "2026-12-31");
  });

  it("stops at today in the year still going", () => {
    const r = yearReview(2026, [spend("2026-12-20", 100), spend("2026-12-24", 500)], "2026-12-23", "2026-01-01", null);
    assert.equal(r.until, "2026-12-23");
    assert.equal(r.expense, 100);
  });

  it("finds the top categories, the heaviest month and day, and the biggest expense", () => {
    const r = yearReview(
      2026,
      [spend("2026-02-01", 300, "বাজার"), spend("2026-02-01", 200, "যাতায়াত"), spend("2026-05-10", 400, "বাজার"), spend("2026-05-11", 100, "খাবার"), spend("2026-05-12", 50, "বিল")],
      "2026-12-31",
      "2026-01-01",
      null,
    );
    assert.deepEqual(r.top.map((c) => c.category), ["বাজার", "যাতায়াত", "খাবার"]);
    assert.equal(r.top[0].amount, 700);
    assert.equal(r.top[0].share, 67);
    assert.deepEqual(r.heaviestMonth, { month: "2026-05", amount: 550 });
    assert.deepEqual(r.heaviestDay, { date: "2026-02-01", amount: 500 });
    assert.equal(r.biggest?.amount, 400);
    assert.equal(r.biggest?.date, "2026-05-10");
    // 2026-02-01 and 2026-05-10 are both Sundays: 500 + 400.
    assert.deepEqual(r.weekday, { day: 0, amount: 900 });
  });

  it("counts days without spending from the first entry ever, with the longest run", () => {
    // Counted from 10 December to the 20th: 11 days, spent on the 12th and the 15th.
    const r = yearReview(2026, [spend("2026-12-12", 100), spend("2026-12-15", 100), earn("2026-12-10", 1000)], "2026-12-20", "2026-12-10", null);
    assert.equal(r.countedDays, 11);
    assert.equal(r.freeDays, 9);
    assert.equal(r.bestRun, 5);
    assert.equal(r.perDay, 18);
  });

  it("counts nothing before anything was written", () => {
    const r = yearReview(2026, [], "2026-12-20", null, null);
    assert.equal(r.countedDays, 0);
    assert.equal(r.freeDays, 0);
    assert.equal(r.heaviestMonth, null);
    assert.equal(r.biggest, null);
    assert.equal(r.rate, null);
  });

  it("compares spending with the year before", () => {
    assert.equal(yearReview(2026, [spend("2026-01-01", 1200)], "2026-12-31", "2025-01-01", 1000).change, 20);
    assert.equal(yearReview(2026, [spend("2026-01-01", 800)], "2026-12-31", "2025-01-01", 1000).change, -20);
    assert.equal(yearReview(2026, [spend("2026-01-01", 800)], "2026-12-31", "2025-01-01", 0).change, null);
  });
});
