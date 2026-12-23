import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { forecast, forecastItems, horizon, usualDay, type ForecastItem } from "@/lib/forecast";
import type { Recurring } from "@/lib/recurring";
import type { Upcoming } from "@/lib/upcoming";

const up = (fields: Partial<Upcoming> & Pick<Upcoming, "kind" | "date" | "amount">): Upcoming => ({ key: `${fields.kind}:${fields.date}`, title: "x", note: null, late: false, ...fields });
const income = (fields: Partial<Recurring>): Recurring => ({
  id: "r1",
  kind: "income",
  amount: 5000,
  category: "ভাড়া আয়",
  sub: null,
  wallet: "cash",
  note: null,
  day: 28,
  lastMonth: "2026-11",
  active: true,
  ...fields,
});

describe("horizon", () => {
  it("is the month's end, or the next month's in its last two days", () => {
    assert.equal(horizon("2026-12-23"), "2026-12-31");
    assert.equal(horizon("2026-12-29"), "2026-12-31");
    assert.equal(horizon("2026-12-30"), "2027-01-31");
    assert.equal(horizon("2026-12-31"), "2027-01-31");
  });
});

describe("usualDay", () => {
  it("averages the days, leaving out the heaviest tenth", () => {
    // 10 days back to yesterday: nine days of 100, one rent day of 10,000.
    const spent = Array.from({ length: 9 }, (_, i) => ({ date: `2026-12-${String(13 + i).padStart(2, "0")}`, amount: 100 }));
    spent.push({ date: "2026-12-22", amount: 10_000 });
    assert.equal(usualDay(spent, "2026-12-23", "2026-12-13"), 100);
  });

  it("counts days with nothing spent as 0", () => {
    assert.equal(usualDay([{ date: "2026-12-22", amount: 100 }], "2026-12-23", "2026-12-19"), 0);
    // 4 days (0, 0, 200, 400): the 400 left out as the heaviest, (0 + 0 + 200) / 3.
    assert.equal(usualDay([{ date: "2026-12-22", amount: 400 }, { date: "2026-12-21", amount: 200 }], "2026-12-23", "2026-12-19"), 67);
  });

  it("is 0 with nothing written before today", () => {
    assert.equal(usualDay([], "2026-12-23", null), 0);
    assert.equal(usualDay([], "2026-12-23", "2026-12-23"), 0);
  });
});

describe("forecastItems", () => {
  it("counts bills out, savings back in, late ones today, and leaves money owed aside", () => {
    const { items, expected } = forecastItems(
      {
        upcoming: [
          up({ kind: "bill", date: "2026-12-25", amount: 1000 }),
          up({ kind: "emi", date: "2026-12-10", amount: 2000, late: true }),
          up({ kind: "get", date: "2026-12-26", amount: 700 }),
          up({ kind: "mature", date: "2026-12-30", amount: 3000 }),
          up({ kind: "pay", date: "2027-01-05", amount: 999 }),
        ],
        recurring: [],
        salary: null,
      },
      "2026-12-23",
      "2026-12-31",
    );
    assert.deepEqual(
      items.map((i) => [i.kind, i.date, i.amount]),
      [
        ["emi", "2026-12-23", -2000],
        ["bill", "2026-12-25", -1000],
        ["mature", "2026-12-30", 3000],
      ],
    );
    assert.equal(expected, 700);
  });

  it("adds the salary and repeating income not added yet", () => {
    const { items } = forecastItems(
      { upcoming: [], recurring: [income({}), income({ id: "r2", lastMonth: "2026-12" }), income({ id: "r3", kind: "expense" })], salary: { amount: 40_000, day: 30, lastMonth: "2026-11" } },
      "2026-12-23",
      "2026-12-31",
    );
    assert.deepEqual(
      items.map((i) => [i.kind, i.date, i.amount]),
      [
        ["income", "2026-12-28", 5000],
        ["salary", "2026-12-30", 40_000],
      ],
    );
  });

  it("leaves out a salary already in, and one whose day has passed", () => {
    assert.equal(forecastItems({ upcoming: [], recurring: [], salary: { amount: 1, day: 30, lastMonth: "2026-12" } }, "2026-12-23", "2026-12-31").items.length, 0);
    assert.equal(forecastItems({ upcoming: [], recurring: [], salary: { amount: 1, day: 5, lastMonth: "2026-11" } }, "2026-12-23", "2026-12-31").items.length, 0);
  });
});

describe("forecast", () => {
  const item = (date: string, amount: number): ForecastItem => ({ key: date, date, amount, kind: amount < 0 ? "bill" : "salary", title: "x" });

  it("takes a usual day off each day, with today's part already spent", () => {
    const f = forecast({ start: 10_000, today: "2026-12-29", daily: 500, spentToday: 200, items: [] });
    assert.equal(f.end, "2026-12-31");
    assert.deepEqual(f.days, [
      { date: "2026-12-29", balance: 9700 },
      { date: "2026-12-30", balance: 9200 },
      { date: "2026-12-31", balance: 8700 },
    ]);
    assert.equal(f.final, 8700);
    assert.equal(f.short, null);
  });

  it("finds the lowest point and the first day it runs short", () => {
    const f = forecast({ start: 1000, today: "2026-12-27", daily: 100, spentToday: 0, items: [item("2026-12-28", -1500), item("2026-12-30", 40_000)] });
    assert.equal(f.short, "2026-12-28");
    assert.deepEqual(f.low, { date: "2026-12-29", balance: -800 });
    assert.equal(f.final, 1000 - 500 - 1500 + 40_000);
  });

  it("leaves out items past the end", () => {
    const f = forecast({ start: 0, today: "2026-12-27", daily: 0, spentToday: 0, items: [item("2027-01-02", 500)] });
    assert.equal(f.final, 0);
    assert.equal(f.items.length, 0);
  });
});
