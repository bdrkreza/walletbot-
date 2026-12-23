import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanCode, ledgerCategories, ledgerMonth, type LedgerEntry, type LedgerMember } from "@/lib/ledger";

const members: LedgerMember[] = [
  { user: "a", name: "Abbu", owner: true },
  { user: "b", name: "Ammu", owner: false },
  { user: "c", name: "Bhaiya", owner: false },
];
let n = 0;
const entry = (user: string, amount: number, date = "2026-12-05", category = "বাজার"): LedgerEntry => ({ id: `e${++n}`, ledger: "L", user, amount, category, note: "", date });

describe("a month of the shared ledger", () => {
  it("splits equally and says who pays whom", () => {
    const m = ledgerMonth([entry("a", 3000), entry("b", 600), entry("a", 600), entry("c", 300, "2026-11-30")], members, "2026-12");
    assert.equal(m.total, 4200);
    assert.equal(m.share, 1400);
    assert.deepEqual(
      m.people.map((p) => [p.user, p.paid, p.balance]),
      [
        ["a", 3600, 2200],
        ["b", 600, -800],
        ["c", 0, -1400],
      ],
    );
    assert.deepEqual(m.settle, [
      { from: "c", to: "a", amount: 1400 },
      { from: "b", to: "a", amount: 800 },
    ]);
  });

  it("needs nothing when everyone paid the same", () => {
    const m = ledgerMonth([entry("a", 500), entry("b", 500), entry("c", 500)], members, "2026-12");
    assert.deepEqual(m.settle, []);
  });

  it("keeps someone who paid and then left in the split", () => {
    const m = ledgerMonth([entry("x", 900)], members, "2026-12");
    assert.equal(m.people.length, 4);
    assert.equal(m.share, 225);
    assert.equal(m.settle.length, 3);
    assert.ok(m.settle.every((s) => s.to === "x" && s.amount === 225));
  });

  it("splits shares that don't divide evenly to the taka", () => {
    const m = ledgerMonth([entry("a", 100)], members, "2026-12");
    assert.equal(m.share, 33.33);
    assert.deepEqual(
      m.settle.map((s) => s.amount),
      [33, 33],
    );
  });

  it("adds up a month's categories", () => {
    const list = [entry("a", 100, "2026-12-01", "বাজার"), entry("b", 250, "2026-12-02", "বিল"), entry("c", 50, "2026-12-03", "বাজার"), entry("a", 999, "2026-11-03", "বিল")];
    assert.deepEqual(ledgerCategories(list, "2026-12"), [
      { category: "বিল", amount: 250 },
      { category: "বাজার", amount: 150 },
    ]);
  });

  it("reads an invite code however it was typed", () => {
    assert.equal(cleanCode(" abcd-1234 "), "ABCD1234");
  });
});
