import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays } from "../src/lib/challenges";
import { bigLine, habits, lift, partOf, weekdayOf, type HabitSpend } from "../src/lib/habits";

// 2026-12-24 is a Thursday.
const TODAY = "2026-12-24";

/** Every day of the last `n` days: ৳100 of groceries, and ৳500 more of eating out on Fridays. */
function weeks(n: number): HabitSpend[] {
  const out: HabitSpend[] = [];
  for (let i = 1; i <= n; i++) {
    const date = addDays(TODAY, -i);
    out.push({ date, amount: 100, category: "বাজার" });
    if (weekdayOf(date) === 5) out.push({ date, amount: 500, category: "রেস্টুরেন্ট" });
  }
  return out;
}

test("weekdays and month parts", () => {
  assert.equal(weekdayOf("2026-12-25"), 5);
  assert.equal(weekdayOf("2026-12-26"), 6);
  assert.equal(partOf("2026-12-01"), "start");
  assert.equal(partOf("2026-12-10"), "start");
  assert.equal(partOf("2026-12-11"), "middle");
  assert.equal(partOf("2026-12-31"), "end");
});

test("a big one-off buy: eight times the usual entry, at least ৳2,000", () => {
  assert.equal(bigLine([100, 100, 200]), 2000);
  assert.equal(bigLine([500, 500, 600]), 4000);
  assert.equal(bigLine([]), Infinity);
});

test("the heaviest weekday is the one with more a day, counted fairly", () => {
  const h = habits(weeks(84), TODAY, 90);
  assert.equal(h.days, 84);
  assert.equal(h.from, addDays(TODAY, -84));
  assert.equal(h.to, addDays(TODAY, -1));
  assert.equal(h.heaviest, 5);
  assert.equal(h.week[0].day, 6, "Saturday first");
  const fri = h.week.find((w) => w.day === 5)!;
  assert.equal(fri.avg, 600);
  assert.equal(fri.count, 12);
  assert.equal(h.week.find((w) => w.day === 1)!.avg, 100);
  // The weekend (Friday 600, Saturday 100) against the other days (100).
  assert.equal(h.weekend, 350);
  assert.equal(h.workdays, 100);
  assert.equal(h.daily, Math.round((84 * 100 + 12 * 500) / 84));
  assert.ok(h.enough);
});

test("a category that keeps to one weekday is noted", () => {
  const h = habits(weeks(84), TODAY, 90);
  assert.equal(h.notes.length, 1);
  const n = h.notes[0];
  assert.equal(n.category, "রেস্টুরেন্ট");
  assert.equal(n.kind, "weekday");
  assert.ok(n.kind === "weekday" && n.day === 5);
  assert.equal(n.share, 1);
});

test("a category spent early in the month is noted by its part", () => {
  const spends: HabitSpend[] = [];
  for (let i = 1; i <= 90; i++) {
    const date = addDays(TODAY, -i);
    spends.push({ date, amount: 100, category: "বাজার" });
    if (Number(date.slice(8, 10)) <= 5) spends.push({ date, amount: 300, category: "পোশাক" });
  }
  const h = habits(spends, TODAY, 90);
  const n = h.notes.find((x) => x.category === "পোশাক");
  assert.ok(n && n.kind === "part" && n.part === "start");
  assert.ok(h.parts[0].avg > h.parts[2].avg);
});

test("days before the first entry and today are left out", () => {
  const spends = weeks(84);
  const h = habits(spends.concat({ date: TODAY, amount: 9999, category: "বাজার" }), TODAY, 365);
  assert.equal(h.days, 84);
  assert.equal(h.from, addDays(TODAY, -84));
});

test("big one-off buys are left out unless asked for", () => {
  const spends = weeks(84).concat({ date: addDays(TODAY, -3), amount: 45000, category: "ইলেকট্রনিক্স" });
  const without = habits(spends, TODAY, 90);
  assert.deepEqual(without.big, { count: 1, sum: 45000, counted: false });
  assert.equal(without.heaviest, 5);
  const counted = habits(spends, TODAY, 90, true);
  assert.equal(counted.big.counted, true);
  assert.equal(counted.total, without.total + 45000);
});

test("too few days says too little", () => {
  const h = habits(weeks(10), TODAY, 90);
  assert.equal(h.enough, false);
  const none = habits([], TODAY, 90);
  assert.equal(none.days, 0);
  assert.equal(none.heaviest, null);
  assert.equal(none.enough, false);
});

test("lift as a percent", () => {
  assert.equal(lift(150, 100), 50);
  assert.equal(lift(80, 100), -20);
  assert.equal(lift(5, 0), 0);
});
