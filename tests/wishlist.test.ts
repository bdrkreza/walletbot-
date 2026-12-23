import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { addDays, endsTonight, suggestWait, wishOrder, wishTotals, wishView, type Wish } from "@/lib/wishlist";

const wish = (o: Partial<Wish>): Wish => ({ id: o.name ?? "x", name: "x", amount: 1000, note: null, since: "2026-12-01", until: "2026-12-08", state: "waiting", decided: null, ...o });

describe("suggestWait", () => {
  it("waits longer the dearer it is", () => {
    assert.equal(suggestWait(500), 3);
    assert.equal(suggestWait(2_000), 7);
    assert.equal(suggestWait(25_000), 14);
    assert.equal(suggestWait(120_000), 30);
  });
});

describe("wishView", () => {
  it("counts the days left and how much of the wait has passed", () => {
    const v = wishView(wish({}), "2026-12-04");
    assert.equal(v.left, 4);
    assert.equal(v.ready, false);
    assert.ok(Math.abs(v.waited - 3 / 7) < 1e-9);
  });
  it("is ready on the last day and after", () => {
    assert.deepEqual(wishView(wish({}), "2026-12-08"), { left: 0, ready: true, waited: 1 });
    assert.equal(wishView(wish({}), "2026-12-20").ready, true);
  });
  it("is never ready once decided", () => {
    assert.equal(wishView(wish({ state: "bought", decided: "2026-12-09" }), "2026-12-20").ready, false);
  });
  it("copes with a wait that starts and ends the same day", () => {
    assert.equal(wishView(wish({ until: "2026-12-01" }), "2026-12-01").waited, 1);
  });
});

describe("wishOrder", () => {
  it("puts waiting ones first, ending soonest first, and decided ones after, latest first", () => {
    const list = [
      wish({ name: "old", state: "skipped", decided: "2026-11-02" }),
      wish({ name: "late", until: "2026-12-30" }),
      wish({ name: "new", state: "bought", decided: "2026-12-10" }),
      wish({ name: "over", until: "2026-12-02" }),
      wish({ name: "soon", until: "2026-12-12" }),
    ];
    assert.deepEqual(wishOrder(list).map((w) => w.name), ["over", "soon", "late", "new", "old"]);
  });
});

describe("wishTotals", () => {
  it("adds up what still waits and this year's decisions", () => {
    const t = wishTotals(
      [
        wish({ amount: 500 }),
        wish({ amount: 3000, state: "skipped", decided: "2026-03-01" }),
        wish({ amount: 1500, state: "skipped", decided: "2026-12-01" }),
        wish({ amount: 9000, state: "skipped", decided: "2025-12-30" }),
        wish({ amount: 2000, state: "bought", decided: "2026-05-05" }),
        wish({ amount: 7000, state: "saving", decided: "2026-05-05" }),
      ],
      "2026",
    );
    assert.deepEqual(t, { waiting: 1, waitingSum: 500, skipped: 2, skippedSum: 4500, bought: 1, boughtSum: 2000 });
  });
});

describe("endsTonight", () => {
  it("names a wish only on the night its wait ends, while it waits", () => {
    assert.equal(endsTonight(wish({}), "2026-12-08"), true);
    assert.equal(endsTonight(wish({}), "2026-12-09"), false);
    assert.equal(endsTonight(wish({ state: "skipped" }), "2026-12-08"), false);
  });
  it("adds days across a month's end", () => {
    assert.equal(addDays("2026-12-28", 7), "2027-01-04");
  });
});
