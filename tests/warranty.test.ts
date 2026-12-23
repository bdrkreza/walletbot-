import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { endOf, noticeTonight, warrantyOrder, warrantyView, type Warranty } from "@/lib/warranty";

const w = (id: string, bought: string, months: number): Warranty => ({ id, name: id, bought, months, seller: null, amount: null, note: null, tx: null });

describe("endOf", () => {
  it("covers to the day before the same date later", () => {
    assert.equal(endOf("2026-01-15", 12), "2027-01-14");
    assert.equal(endOf("2026-06-01", 6), "2026-11-30");
    assert.equal(endOf("2026-11-10", 3), "2027-02-09");
  });

  it("falls on a shorter month's last day first", () => {
    assert.equal(endOf("2026-01-31", 1), "2026-02-27");
    assert.equal(endOf("2027-01-31", 13), "2028-02-28");
  });
});

describe("warrantyView", () => {
  it("counts the days left and how much is used", () => {
    const v = warrantyView(w("a", "2026-01-01", 12), "2026-07-02");
    assert.equal(v.end, "2026-12-31");
    assert.equal(v.left, 183);
    assert.equal(v.state, "active");
    assert.ok(v.used > 0.49 && v.used < 0.51);
  });

  it("is ending soon in its last 30 days, and ended after its last day", () => {
    assert.equal(warrantyView(w("a", "2026-01-01", 12), "2026-12-02").state, "soon");
    assert.equal(warrantyView(w("a", "2026-01-01", 12), "2026-12-31").left, 1);
    const ended = warrantyView(w("a", "2026-01-01", 12), "2027-01-01");
    assert.equal(ended.state, "ended");
    assert.equal(ended.left, 0);
    assert.equal(ended.used, 1);
  });
});

describe("warrantyOrder", () => {
  it("puts the soonest to end first and ended ones last", () => {
    const list = [w("ended-old", "2024-01-01", 12), w("long", "2026-01-01", 36), w("soon", "2026-01-01", 12), w("ended-new", "2025-06-01", 12)];
    assert.deepEqual(warrantyOrder(list, "2026-12-23").map((x) => x.id), ["soon", "long", "ended-new", "ended-old"]);
  });
});

describe("noticeTonight", () => {
  it("is a month before and the day before", () => {
    // Ends 2026-12-31.
    const x = w("a", "2026-01-01", 12);
    assert.equal(noticeTonight(x, "2026-12-01"), "month");
    assert.equal(noticeTonight(x, "2026-12-30"), "tomorrow");
    assert.equal(noticeTonight(x, "2026-12-15"), null);
  });

  it("skips the month's notice for a warranty that short", () => {
    // A month's warranty bought 2026-12-01 ends 2026-12-31: no notice the day it was bought.
    assert.equal(noticeTonight(w("a", "2026-12-01", 1), "2026-12-01"), null);
    assert.equal(noticeTonight(w("a", "2026-12-01", 1), "2026-12-30"), "tomorrow");
  });
});
