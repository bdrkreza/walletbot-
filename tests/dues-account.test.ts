import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { duesByPerson, statementText } from "@/lib/dues-account";
import { due, t } from "./helpers";

describe("dues by person", () => {
  test("one person however the name was typed, with what is open each way", () => {
    const [g, ...rest] = duesByPerson([
      due({ person: "Rahim", direction: "lent", amount: 200 }),
      due({ person: " rahim ", direction: "borrowed", amount: 100 }),
      due({ person: "RAHIM", direction: "lent", amount: 500, settled: true }),
    ]);
    assert.equal(rest.length, 0);
    assert.equal(g.name, "Rahim");
    assert.equal(g.lent, 200);
    assert.equal(g.borrowed, 100);
    assert.equal(g.dues.length, 3);
  });

  test("totals are to the paisa", () => {
    const [g] = duesByPerson([due({ person: "R", direction: "lent", amount: 0.1 }), due({ person: "R", direction: "lent", amount: 0.2 })]);
    assert.equal(g.lent, 0.3);
  });

  test("most open money first, then by name; all settled last", () => {
    const names = duesByPerson([
      due({ person: "Karim", direction: "lent", amount: 100 }),
      due({ person: "Bashir", direction: "lent", amount: 900, settled: true }),
      due({ person: "Anis", direction: "borrowed", amount: 100 }),
      due({ person: "Rahim", direction: "lent", amount: 400 }),
    ]).map((g) => g.name);
    assert.deepEqual(names, ["Rahim", "Anis", "Karim", "Bashir"]);
  });
});

describe("the account note sent to a person", () => {
  const opts = { today: "2026-12-22", lang: "en" as const, t };

  test("both sides, their totals, one taken from the other, and where it leaves us", () => {
    const text = statementText("Rahim", [
      due({ person: "Rahim", direction: "lent", amount: 150, note: "tea", occurred_on: "2026-03-02" }),
      due({ person: "Rahim", direction: "lent", amount: 50, occurred_on: "2026-01-02" }),
      due({ person: "Rahim", direction: "borrowed", amount: 100 }),
    ], opts);
    assert.match(text, /^Rahim, our account\n/);
    assert.match(text, /📥 You owe me\n.*৳ 50\n.*tea — ৳ 150\nTotal: ৳ 200\n/);
    assert.match(text, /📤 I owe you\n.*৳ 100\nTotal: ৳ 100\n/);
    assert.ok(text.includes("🧮 ৳ 200 − ৳ 100 = ৳ 100"));
    assert.ok(text.includes("👉 In all you owe me ৳ 100"));
  });

  test("when I owe more, it says so", () => {
    const text = statementText("Rahim", [due({ person: "Rahim", direction: "lent", amount: 40 }), due({ person: "Rahim", direction: "borrowed", amount: 100 })], opts);
    assert.ok(text.includes("🧮 ৳ 100 − ৳ 40 = ৳ 60"));
    assert.ok(text.includes("👉 In all I owe you ৳ 60"));
  });

  test("equal both ways is even; nothing open is even too", () => {
    assert.ok(statementText("R", [due({ person: "R", direction: "lent", amount: 0.1 }), due({ person: "R", direction: "lent", amount: 0.2 }), due({ person: "R", direction: "borrowed", amount: 0.3 })], opts).includes("👉 In all: we're even"));
    assert.ok(statementText("R", [due({ person: "R", direction: "lent", amount: 10, settled: true })], opts).includes("👉 Nothing is open: we're even"));
  });

  test("one side only: no subtraction line", () => {
    assert.ok(!statementText("R", [due({ person: "R", direction: "lent", amount: 10 })], opts).includes("🧮"));
  });

  test("what was settled, newest first, a part payment marked as one", () => {
    const text = statementText("R", [
      due({ person: "R", direction: "lent", amount: 300, part_of: "x" }),
      due({ person: "R", direction: "lent", amount: 200, part_of: "x", settled: true, settled_on: "2026-05-01" }),
      due({ person: "R", direction: "borrowed", amount: 70, settled: true, settled_on: "2026-06-01" }),
    ], opts);
    const settled = text.slice(text.indexOf("✅ Settled"));
    const lines = settled.split("\n").slice(1);
    assert.equal(lines.length, 2);
    assert.match(lines[0], /৳ 70 I paid you back —/);
    assert.match(lines[1], /৳ 200 you paid me back \(in part\) —/);
  });
});
