import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { challengeOrder, challengeState, daysIn, runInMonth, saveTotal, spentDays, streakOf, weeksOf, type Challenge, type DaySpend } from "@/lib/challenges";

const spend = (date: string, amount = 100, category = "খাবার"): DaySpend => ({ date, category, amount });
const challenge = (fields: Partial<Challenge> & Pick<Challenge, "kind">): Challenge => ({
  id: "c1",
  name: "test",
  start: "2026-12-01",
  end: "2026-12-31",
  target: 10,
  category: null,
  step: null,
  ticks: [],
  ...fields,
});

describe("days without spending (streakOf)", () => {
  it("counts back from today while nothing is spent", () => {
    const s = streakOf(spentDays([spend("2026-12-18")]), "2026-12-22", "2026-12-01");
    assert.equal(s.current, 4);
    assert.equal(s.todayFree, true);
  });

  it("is broken by anything spent today", () => {
    const s = streakOf(spentDays([spend("2026-12-22")]), "2026-12-22", "2026-12-01");
    assert.equal(s.current, 0);
    assert.equal(s.todayFree, false);
  });

  it("does not count days before the first entry", () => {
    const s = streakOf(new Set(), "2026-12-22", "2026-12-20");
    assert.equal(s.current, 3);
    assert.equal(s.best, 3);
    assert.equal(s.last30.filter((d) => d.free === null).length, 27);
  });

  it("finds the longest run and the month's free days", () => {
    const days = ["2026-11-01", "2026-11-12", "2026-12-05", "2026-12-06", "2026-12-20"].map((d) => spend(d));
    const s = streakOf(spentDays(days), "2026-12-22", "2026-11-01");
    // 13 Nov to 4 Dec.
    assert.equal(s.best, 22);
    assert.equal(s.current, 2);
    assert.equal(s.monthFree, 22 - 3);
  });

  it("ignores a zero amount", () => {
    assert.equal(spentDays([spend("2026-12-22", 0)]).size, 0);
  });
});

describe("the run on Home (runInMonth)", () => {
  it("counts to the last day something was spent", () => {
    assert.equal(runInMonth(["2026-12-10", "2026-12-19"], "2026-12-22", "2026-12-01"), 3);
  });
  it("is 0 when today is spent", () => {
    assert.equal(runInMonth(["2026-12-22"], "2026-12-22", "2026-12-01"), 0);
  });
  it("can't tell when the month shows nothing spent", () => {
    assert.equal(runInMonth([], "2026-12-22", "2026-12-01"), null);
  });
});

describe("a no-spend challenge", () => {
  it("counts free days between its start and today", () => {
    const st = challengeState(challenge({ kind: "nospend", target: 10 }), [spend("2026-12-02"), spend("2026-12-10")], "2026-12-15");
    assert.equal(st.have, 13);
    assert.equal(st.status, "done");
  });

  it("is still on while the days left can make it", () => {
    const days = Array.from({ length: 14 }, (_, i) => spend(`2026-12-${String(i + 1).padStart(2, "0")}`));
    const st = challengeState(challenge({ kind: "nospend", target: 15 }), days, "2026-12-15");
    // Only the 15th is free so far; the 16th to the 31st could be: 1 + 16 = 17 ≥ 15.
    assert.equal(st.have, 1);
    assert.equal(st.status, "on");
    assert.equal(st.daysLeft, 17);
  });

  it("fails once the days left can't make it", () => {
    const days = Array.from({ length: 20 }, (_, i) => spend(`2026-12-${String(i + 1).padStart(2, "0")}`));
    const st = challengeState(challenge({ kind: "nospend", target: 15 }), days, "2026-12-20");
    assert.equal(st.status, "failed");
  });

  it("waits before it starts", () => {
    const st = challengeState(challenge({ kind: "nospend", start: "2027-01-01", end: "2027-01-31" }), [], "2026-12-22");
    assert.equal(st.status, "upcoming");
    assert.equal(st.have, 0);
    assert.equal(st.daysLeft, 31);
  });
});

describe("a spending cap", () => {
  const cap = challenge({ kind: "cap", target: 3000, category: "খাবার" });

  it("adds only its category within its days", () => {
    const st = challengeState(cap, [spend("2026-11-30", 900), spend("2026-12-03", 1000), spend("2026-12-04", 500, "যাতায়াত"), spend("2026-12-24", 700)], "2026-12-22");
    assert.equal(st.have, 1000);
    assert.equal(st.status, "on");
    // 2000 left over 10 days, the 22nd to the 31st.
    assert.equal(st.perDay, 200);
  });

  it("fails when it goes over", () => {
    assert.equal(challengeState(cap, [spend("2026-12-03", 3000.5)], "2026-12-22").status, "failed");
  });

  it("is won once its days are over within the cap", () => {
    const st = challengeState(cap, [spend("2026-12-03", 3000)], "2027-01-02");
    assert.equal(st.status, "done");
    assert.equal(st.daysLeft, 0);
  });
});

describe("a weekly savings challenge", () => {
  const save = challenge({ kind: "save", start: "2026-12-01", end: "2026-12-28", step: 100 });

  it("runs whole weeks, a part week counted", () => {
    assert.equal(weeksOf("2026-12-01", "2026-12-28"), 4);
    assert.equal(weeksOf("2026-12-01", "2026-12-29"), 5);
    assert.equal(daysIn("2026-12-01", "2026-12-01"), 1);
    assert.equal(saveTotal(100, 4), 1000);
    assert.equal(saveTotal(10, 52), 13780);
  });

  it("knows this week's amount and the weeks left unmarked", () => {
    const st = challengeState({ ...save, ticks: [1] }, [], "2026-12-16");
    assert.equal(st.week, 3);
    assert.equal(st.weekAmount, 300);
    assert.deepEqual(st.behind, [2]);
    assert.equal(st.have, 100);
    assert.equal(st.need, 1000);
    assert.equal(st.status, "on");
  });

  it("is done when every week is marked, and ignores weeks it doesn't have", () => {
    assert.equal(challengeState({ ...save, ticks: [1, 2, 3, 4, 9] }, [], "2026-12-16").status, "done");
    assert.equal(challengeState({ ...save, ticks: [1, 2, 3, 4, 9] }, [], "2026-12-16").have, 1000);
  });

  it("is over, not failed, when time runs out", () => {
    const st = challengeState({ ...save, ticks: [1, 3] }, [], "2027-01-05");
    assert.equal(st.status, "over");
    assert.deepEqual(st.behind, [2, 4]);
    assert.equal(st.week, null);
  });
});

describe("the list's order", () => {
  it("puts running ones first, soonest to end, then ended ones, latest first", () => {
    const list = [
      challenge({ kind: "nospend", id: "old", end: "2026-11-30" }),
      challenge({ kind: "nospend", id: "late", end: "2027-03-01" }),
      challenge({ kind: "nospend", id: "older", end: "2026-10-31" }),
      challenge({ kind: "nospend", id: "soon", end: "2026-12-31" }),
    ];
    assert.deepEqual(
      challengeOrder(list, "2026-12-22").map((c) => c.id),
      ["soon", "late", "old", "older"],
    );
  });
});
