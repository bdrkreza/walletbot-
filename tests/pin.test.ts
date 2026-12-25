import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPin, easyPin, minutesLeft } from "../src/lib/pin";
import { pinPassword } from "../src/lib/pin-server";

test("a PIN is six digits, Bangla ones too", () => {
  assert.equal(cleanPin("482913"), "482913");
  assert.equal(cleanPin("৪৮২৯১৩"), "482913");
  assert.equal(cleanPin("48291"), null);
  assert.equal(cleanPin("4829134"), null);
  assert.equal(cleanPin("48a913"), null);
  assert.equal(cleanPin(""), null);
});

test("PINs anyone would guess first are easy", () => {
  for (const p of ["000000", "111111", "123456", "234567", "987654", "654321"]) assert.equal(easyPin(p), true, p);
  for (const p of ["482913", "112233", "135790", "120000"]) assert.equal(easyPin(p), false, p);
});

test("the password depends on the number, the PIN and the secret", () => {
  const a = pinPassword("8801712345678", "482913", "s1");
  assert.equal(a, pinPassword("8801712345678", "482913", "s1"));
  assert.notEqual(a, pinPassword("8801712345679", "482913", "s1"));
  assert.notEqual(a, pinPassword("8801712345678", "482914", "s1"));
  assert.notEqual(a, pinPassword("8801712345678", "482913", "s2"));
  assert.ok(a.length >= 40, "long enough for Supabase's password rules");
  assert.ok(!a.includes("482913"), "the PIN is not in it");
});

test("minutes left round up and are at least one", () => {
  const now = Date.parse("2026-12-25T10:00:00Z");
  assert.equal(minutesLeft("2026-12-25T10:14:01Z", now), 15);
  assert.equal(minutesLeft("2026-12-25T10:00:05Z", now), 1);
  assert.equal(minutesLeft("2026-12-25T09:59:00Z", now), 1);
});
