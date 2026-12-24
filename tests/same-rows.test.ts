import { test } from "node:test";
import assert from "node:assert/strict";
import { sameRows } from "../src/lib/same-rows";
import type { TxRow } from "../src/lib/queries";

const row = (id: string, more: Partial<TxRow> = {}): TxRow => ({
  id,
  kind: "expense",
  amount: 100,
  note: null,
  source: "text",
  occurred_on: "2026-12-24",
  wallet: "cash",
  sub: null,
  category: { name: "খাবার", color: "#f00" },
  ...more,
});

test("the same entries in another order are the same", () => {
  assert.equal(sameRows([row("a"), row("b")], [row("b"), row("a")]), true);
  assert.equal(sameRows([], []), true);
});

test("a changed value, a missing or an extra entry is not", () => {
  assert.equal(sameRows([row("a")], [row("a", { amount: 120 })]), false);
  assert.equal(sameRows([row("a")], [row("a", { category: { name: "বাজার", color: "#f00" } })]), false);
  assert.equal(sameRows([row("a"), row("b")], [row("a")]), false);
  assert.equal(sameRows([row("a"), row("b")], [row("a"), row("c")]), false);
  assert.equal(sameRows([row("a"), row("a")], [row("a"), row("b")]), false);
});

test("a shop or note not known is the same as none, and the time it changed doesn't count", () => {
  assert.equal(sameRows([row("a", { shop: undefined })], [row("a", { shop: null })]), true);
  assert.equal(sameRows([row("a", { updated_at: "x" })], [row("a")]), true);
});
