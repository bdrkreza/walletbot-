import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, depositEvents, depositState, depositsTotal, type Deposit } from "@/lib/deposits";

const dep = (fields: Partial<Deposit> & Pick<Deposit, "kind" | "amount" | "rate" | "start" | "months">): Deposit => ({
  id: "x",
  name: "test",
  every: 0,
  tax: 0,
  closed: false,
  ...fields,
});

describe("dates a number of months on", () => {
  test("the same day, or the month's last", () => {
    assert.equal(addMonths("2026-01-15", 1), "2026-02-15");
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2026-11-30", 3), "2027-02-28");
    assert.equal(addMonths("2026-12-10", 12), "2027-12-10");
    assert.equal(addMonths("2026-03-10", -3), "2025-12-10");
  });
});

describe("a DPS", () => {
  const dps = dep({ kind: "dps", amount: 1000, rate: 0, start: "2026-01-10", months: 12 });

  test("with no profit: what is in is what was put in", () => {
    const s = depositState(dps, "2026-03-10");
    assert.equal(s.putIn, 3000); // Jan, Feb, Mar
    assert.equal(s.now, 3000);
    assert.equal(s.atEnd, 12000);
    assert.equal(s.ends, "2027-01-10");
    assert.deepEqual(s.next, { date: "2026-04-10", kind: "installment", amount: 1000 });
  });

  test("the day before an installment, it isn't counted yet", () => {
    assert.equal(depositState(dps, "2026-03-09").putIn, 2000);
  });

  test("monthly compound profit, less the tax", () => {
    const s = depositState(dep({ kind: "dps", amount: 1000, rate: 12, start: "2026-01-01", months: 12, tax: 10 }), "2026-01-01");
    // 1000 a month at 1% a month, each in from the start of its month: 12,809.33 gross.
    assert.equal(s.profit, Math.round((12809.33 - 12000) * 0.9 * 100) / 100);
    assert.equal(s.atEnd, Math.round((12000 + (12809.33 - 12000) * 0.9) * 100) / 100);
  });

  test("past its end: nothing more due, and worth what it came to", () => {
    const s = depositState(dps, "2027-02-01");
    assert.equal(s.matured, true);
    assert.equal(s.next, null);
    assert.equal(s.now, 12000);
  });

  test("its installments in a window, and the end", () => {
    assert.deepEqual(depositEvents(dps, "2026-12-01", "2027-01-31"), [
      { date: "2026-12-10", kind: "installment", amount: 1000 },
      { date: "2027-01-10", kind: "maturity", amount: 12000 },
    ]);
  });
});

describe("an FDR", () => {
  const fdr = dep({ kind: "fdr", amount: 100000, rate: 9, start: "2026-01-01", months: 12, tax: 10 });

  test("simple profit for the term, less tax, all at the end", () => {
    const s = depositState(fdr, "2026-07-01");
    assert.equal(s.profit, 8100);
    assert.equal(s.atEnd, 108100);
    assert.equal(s.now, 104050); // six months earned
    assert.deepEqual(s.next, { date: "2027-01-01", kind: "maturity", amount: 108100 });
  });

  test("not opened yet: nothing in", () => {
    assert.equal(depositState(fdr, "2025-12-01").putIn, 0);
    assert.equal(depositState(fdr, "2025-12-01").now, 0);
  });
});

describe("sanchayapatra paying profit every three months", () => {
  const s3 = dep({ kind: "sanchay", amount: 500000, rate: 11.04, start: "2026-01-15", months: 36, every: 3, tax: 10 });

  test("each payment, after tax, and what was paid so far", () => {
    const s = depositState(s3, "2026-07-20");
    assert.equal(s.paidOut, Math.round(500000 * 0.1104 * 0.25 * 0.9 * 100) / 100 * 2);
    assert.deepEqual(s.next, { date: "2026-10-15", kind: "profit", amount: 12420 });
    assert.equal(s.now, 500000);
    assert.equal(s.atEnd, 500000);
  });

  test("the last payment comes with the sum, at the end", () => {
    const s = depositState(s3, "2028-11-01");
    assert.deepEqual(s.next, { date: "2029-01-15", kind: "maturity", amount: 512420 });
    assert.deepEqual(depositEvents(s3, "2028-10-01", "2029-01-31"), [
      { date: "2028-10-15", kind: "profit", amount: 12420 },
      { date: "2029-01-15", kind: "maturity", amount: 512420 },
    ]);
  });

  test("every month: twelve payments a year", () => {
    const monthly = dep({ kind: "sanchay", amount: 120000, rate: 12, start: "2026-01-01", months: 60, every: 1, tax: 0 });
    assert.equal(depositEvents(monthly, "2026-01-01", "2026-12-31").filter((e) => e.kind === "profit").length, 11); // Feb to Dec
    assert.equal(depositState(monthly, "2026-12-01").paidOut, 1200 * 11);
  });
});

describe("all schemes together", () => {
  test("closed ones aren't counted; one past its end is, until taken out", () => {
    const list = [
      dep({ kind: "fdr", amount: 50000, rate: 0, start: "2025-01-01", months: 12 }),
      dep({ kind: "fdr", amount: 20000, rate: 0, start: "2026-01-01", months: 12, closed: true }),
      dep({ kind: "dps", amount: 500, rate: 0, start: "2026-10-05", months: 24 }),
    ];
    assert.deepEqual(depositsTotal(list, "2026-12-05"), { putIn: 51500, now: 51500, atEnd: 62000 });
  });

  test("a closed one has nothing due", () => {
    assert.deepEqual(depositEvents(dep({ kind: "dps", amount: 500, rate: 0, start: "2026-10-05", months: 24, closed: true }), "2026-01-01", "2027-01-01"), []);
  });
});

describe("in the upcoming list", () => {
  test("a DPS installment to keep ready, and money coming back from a scheme's end", async () => {
    const { upcoming } = await import("@/lib/upcoming");
    const items = upcoming(
      {
        recurring: [],
        installments: [],
        debts: [],
        deposits: [
          dep({ kind: "dps", amount: 2000, rate: 0, start: "2026-06-25", months: 24 }),
          dep({ kind: "fdr", amount: 50000, rate: 0, start: "2025-12-30", months: 12 }),
        ],
      },
      "2026-12-20",
    );
    assert.deepEqual(
      items.map((i) => [i.date, i.kind, i.amount]),
      [
        ["2026-12-25", "save", 2000],
        ["2026-12-30", "mature", 50000],
        // 25 January is past the 30 days the list looks ahead.
      ],
    );
  });
});
