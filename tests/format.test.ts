import { test } from "node:test";
import assert from "node:assert/strict";
import { bn, dayLabel, monthLabel, money, numberFormat, todayDhaka, weekdayLine } from "../src/lib/format";

// The formatters are made once and kept (they are slow to make); what they write must not change.
const NUMBERS = [0, -0, 1, 7.5, 10.25, 12.345, 999.999, 1250, 12500, 123456.78, 9876543.21, -42, -1234.5];

test("numbers read the same as toLocaleString did", () => {
  for (const n of NUMBERS) {
    assert.equal(bn(n), n.toLocaleString("bn-BD", { maximumFractionDigits: 2 }));
    assert.equal(bn(n, "en"), n.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
    assert.equal(money(n), `${n < 0 ? "-" : ""}৳ ${Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
    assert.equal(numberFormat("en-IN").format(Math.round(n)), Math.round(n).toLocaleString("en-IN"));
  }
});

test("dates read the same as toLocaleDateString did", () => {
  for (const month of ["2026-01", "2026-12", "2027-06"]) {
    for (const lang of ["bn", "en"] as const)
      assert.equal(monthLabel(month, lang), new Date(`${month}-01T12:00:00Z`).toLocaleDateString(lang === "en" ? "en-GB" : "bn-BD", { month: "long", year: "numeric", timeZone: "UTC" }));
  }
  for (const date of ["2025-03-09", "2026-12-01"]) {
    assert.equal(dayLabel(date), new Date(`${date}T12:00:00Z`).toLocaleDateString("bn-BD", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" }));
    assert.equal(weekdayLine(date, "en"), new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }));
  }
  assert.equal(todayDhaka(), new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }));
});
