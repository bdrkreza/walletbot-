import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { addDays, findRestock, neededTomorrow, type RestockRow } from "@/lib/restock";

const row = (date: string, o: Partial<RestockRow> = {}): RestockRow => ({ date, amount: 1450, category: "জ্বালানি", note: "গ্যাস সিলিন্ডার", ...o });
/** Bought every `gap` days back from `last`, `n` times. */
const every = (last: string, gap: number, n: number, o: Partial<RestockRow> = {}) => Array.from({ length: n }, (_, i) => row(addDays(last, -gap * (n - 1 - i)), o));

describe("findRestock", () => {
  it("finds a cylinder bought every 40 days and says when the next is due", () => {
    const [r, ...rest] = findRestock(every("2026-11-15", 40, 4), "2026-12-22");
    assert.equal(rest.length, 0);
    assert.equal(r.name, "গ্যাস সিলিন্ডার");
    assert.equal(r.every, 40);
    assert.equal(r.next, "2026-12-25");
    assert.equal(r.left, 3);
    assert.equal(r.times, 4);
  });
  it("waits until it is near", () => {
    assert.equal(findRestock(every("2026-11-15", 40, 4), "2026-12-10").length, 0);
  });
  it("keeps one that is past, and drops one given up", () => {
    assert.equal(findRestock(every("2026-11-15", 40, 4), "2027-01-05")[0].left, -11);
    assert.equal(findRestock(every("2026-11-15", 40, 4), "2027-02-10").length, 0);
  });
  it("needs three times bought, at gaps that hold steady", () => {
    assert.equal(findRestock(every("2026-11-15", 40, 2), "2026-12-24").length, 0);
    const odd = [row("2026-06-01"), row("2026-06-10"), row("2026-09-20"), row("2026-10-01")];
    assert.equal(findRestock(odd, "2026-10-15").length, 0);
  });
  it("leaves out everyday shopping and what a repeating entry writes", () => {
    assert.equal(findRestock(every("2026-12-20", 3, 10, { note: "সবজি" }), "2026-12-22").length, 0);
    const rent = every("2026-12-01", 30, 4, { note: "ইন্টারনেট বিল", category: "বিল", amount: 1000 });
    assert.equal(findRestock(rent, "2026-12-29").length, 1);
    assert.equal(findRestock(rent, "2026-12-29", [{ kind: "expense", category: "বিল", amount: 1000 }]).length, 0);
  });
  it("matches notes with figures and tags, and takes the price book's name and quantity", () => {
    const rows = [
      row("2026-10-01", { note: "চাল ২৫ কেজি #বাসা", item: "চাল", qty: 25, unit: "kg", amount: 1700 }),
      row("2026-10-22", { note: "চাল", item: "চাল", qty: 25, unit: "kg", amount: 1750 }),
      row("2026-11-12", { note: "চাল ২৫ কেজি", item: "চাল", qty: 20, unit: "kg", amount: 1500 }),
    ];
    const [r] = findRestock(rows, "2026-12-01");
    assert.equal(r.name, "চাল");
    assert.equal(r.qty, 20);
    assert.equal(r.unit, "kg");
    assert.equal(r.amount, 1500);
    assert.equal(r.next, "2026-12-03");
  });
  it("counts two buys on one day once", () => {
    const rows = [...every("2026-11-15", 40, 3), row("2026-11-15", { amount: 200 })];
    assert.equal(findRestock(rows, "2026-12-22")[0].times, 3);
  });
  it("reads a name from a note with its figures taken out", () => {
    const rows = every("2026-11-15", 30, 3, { note: "ডায়াবেটিসের ওষুধ ১,২০০৳" });
    assert.equal(findRestock(rows, "2026-12-13")[0].name, "ডায়াবেটিসের ওষুধ");
  });
});

describe("neededTomorrow", () => {
  it("picks those due tomorrow", () => {
    const list = findRestock([...every("2026-11-15", 40, 4), ...every("2026-12-01", 20, 3, { note: "ডিটারজেন্ট", amount: 300 })], "2026-12-20");
    assert.deepEqual(neededTomorrow(list).map((r) => r.name), ["ডিটারজেন্ট"]);
  });
});
