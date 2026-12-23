import { test } from "node:test";
import assert from "node:assert/strict";
import { fold, icsText, toIcs } from "../src/lib/bill-calendar";
import { upcoming } from "../src/lib/upcoming";
import type { Recurring } from "../src/lib/recurring";

const bytes = (s: string) => new TextEncoder().encode(s).length;
const unfold = (s: string) => s.replace(/\r\n /g, "");

test("text is escaped as the standard asks", () => {
  assert.equal(icsText("a, b; c\\d\ne"), "a\\, b\\; c\\\\d\\ne");
});

test("long lines fold at 75 bytes, never inside a Bangla letter", () => {
  const line = `SUMMARY:${"বিদ্যুৎ বিল ".repeat(20)}`;
  const folded = fold(line);
  for (const part of folded.split("\r\n")) assert.ok(bytes(part) <= 75, `${bytes(part)} bytes`);
  assert.equal(unfold(folded), line);
  assert.ok(!folded.includes("\uFFFD"));
  assert.equal(fold("SHORT:x"), "SHORT:x");
});

test("each bill is an all-day event with a reminder and a stable UID", () => {
  const ics = toIcs([{ uid: "bill:abc:2027-01", date: "2027-01-31", summary: "বিল: ভাড়া · ৳ 15,000", description: "বাসা" }], { name: "My Wallet: বিল", now: "2026-12-23T10:11:12.345Z" });
  const lines = unfold(ics).split("\r\n");
  assert.ok(ics.endsWith("\r\n"));
  assert.equal(lines[0], "BEGIN:VCALENDAR");
  assert.ok(lines.includes("UID:bill-abc-2027-01@my-wallet"));
  assert.ok(lines.includes("DTSTAMP:20261223T101112Z"));
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20270131"));
  // The end is the next day, across a month's end.
  assert.ok(lines.includes("DTEND;VALUE=DATE:20270201"));
  assert.ok(lines.includes("SUMMARY:বিল: ভাড়া · ৳ 15\\,000"));
  assert.ok(lines.includes("DESCRIPTION:বাসা"));
  assert.ok(lines.includes("TRIGGER:-PT3H"));
  assert.equal(lines.filter((l) => l === "BEGIN:VEVENT").length, 1);
  assert.equal(lines.at(-2), "END:VCALENDAR");
});

const rent: Recurring = { id: "r1", kind: "expense", amount: 15000, category: "বাসা", sub: null, wallet: "cash", note: "ভাড়া", day: 5, lastMonth: "2026-12", active: true } as Recurring;

test("a repeating bill comes every month of a year, from the first not added yet", () => {
  const items = upcoming({ recurring: [rent], installments: [], debts: [] }, "2026-12-23", 365);
  assert.equal(items.length, 12);
  assert.equal(items[0].date, "2027-01-05");
  assert.equal(items.at(-1)!.date, "2027-12-05");
});

test("the usual 30 days still show this month's and next month's only", () => {
  const items = upcoming({ recurring: [{ ...rent, lastMonth: null }], installments: [], debts: [] }, "2026-12-01", 30);
  assert.deepEqual(items.map((i) => i.date), ["2026-12-05"]);
});
