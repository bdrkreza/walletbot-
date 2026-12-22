import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { planOffset, planPaybacks } from "@/lib/paybacks";
import { due, payback, t } from "./helpers";

const steps = (r: ReturnType<typeof planPaybacks>) => {
  if ("error" in r) assert.fail(`expected steps, got error: ${r.error}`);
  return r.steps;
};
const error = (r: { error: string } | object) => {
  assert.ok("error" in r, "expected an error");
  return (r as { error: string }).error;
};

describe("money paid back (planPaybacks)", () => {
  test("the exact amount settles the due whole, into the card's wallet", () => {
    const d = due({ person: "Rahim", direction: "lent", amount: 500 });
    assert.deepEqual(steps(planPaybacks([d], [payback("back", "Rahim", 500, "bkash")], t)), [{ id: d.id, whole: true, wallet: "bkash" }]);
  });

  test("oldest due first; where the money runs out, part of the next", () => {
    const newer = due({ person: "Rahim", direction: "lent", amount: 300, occurred_on: "2026-02-10" });
    const older = due({ person: "Rahim", direction: "lent", amount: 500, occurred_on: "2026-01-05" });
    assert.deepEqual(steps(planPaybacks([newer, older], [payback("back", "Rahim", 600)], t)), [
      { id: older.id, whole: true, wallet: null },
      { id: newer.id, whole: false, paid: 100, wallet: null },
    ]);
  });

  test("less than the oldest due pays part of it only", () => {
    const d = due({ person: "Rahim", direction: "lent", amount: 1000 });
    assert.deepEqual(steps(planPaybacks([d], [payback("back", "Rahim", 250.5)], t)), [{ id: d.id, whole: false, paid: 250.5, wallet: null }]);
  });

  test("money they paid me settles only what they owe me, and mine to them only what I owe", () => {
    const theyOwe = due({ person: "Rahim", direction: "lent", amount: 200 });
    const iOwe = due({ person: "Rahim", direction: "borrowed", amount: 200 });
    assert.deepEqual(steps(planPaybacks([theyOwe, iOwe], [payback("back", "Rahim", 200)], t)), [{ id: theyOwe.id, whole: true, wallet: null }]);
    assert.deepEqual(steps(planPaybacks([theyOwe, iOwe], [payback("repaid", "Rahim", 200)], t)), [{ id: iOwe.id, whole: true, wallet: null }]);
  });

  test("more than is open is refused, saying how much is open", () => {
    const d = due({ person: "Rahim", direction: "lent", amount: 500 });
    assert.match(error(planPaybacks([d], [payback("back", "Rahim", 501)], t)), /500.*501/);
  });

  test("a name with no open due that way is refused", () => {
    const d = due({ person: "Rahim", direction: "borrowed", amount: 500 });
    assert.match(error(planPaybacks([d], [payback("back", "Rahim", 100)], t)), /no open due Rahim owes you/);
    assert.match(error(planPaybacks([d], [payback("repaid", "Karim", 100)], t)), /no open due you owe Karim/);
  });

  test("the name is matched whatever its case or spacing, and by part when only one fits", () => {
    const d = due({ person: "Rahim Uddin", direction: "lent", amount: 100 });
    assert.equal(steps(planPaybacks([d], [payback("back", "  rahim   uddin ", 100)], t))[0].id, d.id);
    assert.equal(steps(planPaybacks([d], [payback("back", "Rahim", 100)], t))[0].id, d.id);
  });

  test("a part of a name that fits two people is refused, not guessed", () => {
    const a = due({ person: "Rahim Uddin", direction: "lent", amount: 100 });
    const b = due({ person: "Rahim Khan", direction: "lent", amount: 100 });
    error(planPaybacks([a, b], [payback("back", "Rahim", 100)], t));
  });

  test("paisa add up exactly (0.1 + 0.2 settles both)", () => {
    const a = due({ person: "Rahim", direction: "lent", amount: 0.1, occurred_on: "2026-01-01" });
    const b = due({ person: "Rahim", direction: "lent", amount: 0.2, occurred_on: "2026-01-02" });
    assert.deepEqual(
      steps(planPaybacks([a, b], [payback("back", "Rahim", 0.3)], t)).map((s) => s.whole),
      [true, true],
    );
  });

  test("two lines for one person each settle their own dues", () => {
    const a = due({ person: "Rahim", direction: "lent", amount: 100, occurred_on: "2026-01-01" });
    const b = due({ person: "Rahim", direction: "lent", amount: 200, occurred_on: "2026-01-02" });
    assert.deepEqual(
      steps(planPaybacks([a, b], [payback("back", "Rahim", 100), payback("back", "Rahim", 200)], t)).map((s) => s.id),
      [a.id, b.id],
    );
  });

  test("two lines that would both cut into one due are refused", () => {
    const d = due({ person: "Rahim", direction: "lent", amount: 500 });
    assert.match(error(planPaybacks([d], [payback("back", "Rahim", 100), payback("back", "Rahim", 100)], t)), /two lines/);
  });

  test("lines that are not paybacks are left alone", () => {
    const d = due({ person: "Rahim", direction: "lent", amount: 500 });
    const expense = { type: "expense" as const, amount: 80, person: null, category: "খাবার", note: "", date: "2026-02-01" };
    assert.deepEqual(steps(planPaybacks([d], [expense], t)), []);
  });
});

describe("setting the two sides off (planOffset)", () => {
  test("they owe 200, I owe 100: 100 off each side, they still owe 100", () => {
    const theyOwe = due({ person: "Rahim", direction: "lent", amount: 200 });
    const iOwe = due({ person: "Rahim", direction: "borrowed", amount: 100 });
    const plan = planOffset([theyOwe, iOwe], "Rahim", t);
    assert.ok(!("error" in plan));
    assert.equal(plan.amount, 100);
    assert.equal(plan.left, 100);
    assert.deepEqual(plan.steps, [
      { id: theyOwe.id, whole: false, paid: 100, wallet: null },
      { id: iOwe.id, whole: true, wallet: null },
    ]);
  });

  test("I owe more: left is below 0", () => {
    const plan = planOffset([due({ person: "Rahim", direction: "lent", amount: 50 }), due({ person: "Rahim", direction: "borrowed", amount: 120 })], "Rahim", t);
    assert.ok(!("error" in plan));
    assert.equal(plan.amount, 50);
    assert.equal(plan.left, -70);
  });

  test("the same both ways settles everything, and leaves us even", () => {
    const list = [
      due({ person: "Rahim", direction: "lent", amount: 100, occurred_on: "2026-01-01" }),
      due({ person: "Rahim", direction: "lent", amount: 50, occurred_on: "2026-01-03" }),
      due({ person: "Rahim", direction: "borrowed", amount: 150 }),
    ];
    const plan = planOffset(list, "Rahim", t);
    assert.ok(!("error" in plan));
    assert.equal(plan.left, 0);
    assert.equal(plan.steps.length, 3);
    assert.ok(plan.steps.every((s) => s.whole));
  });

  test("paisa: 0.1 + 0.2 against 0.3 is even, not 0.0000001 apart", () => {
    const plan = planOffset(
      [due({ person: "R", direction: "lent", amount: 0.1 }), due({ person: "R", direction: "lent", amount: 0.2 }), due({ person: "R", direction: "borrowed", amount: 0.3 })],
      "R",
      t,
    );
    assert.ok(!("error" in plan));
    assert.equal(plan.amount, 0.3);
    assert.equal(plan.left, 0);
    assert.ok(plan.steps.every((s) => s.whole));
  });

  test("open one way only: nothing to set off", () => {
    assert.match(error(planOffset([due({ person: "Rahim", direction: "lent", amount: 100 })], "Rahim", t)), /nothing to set off/);
  });

  test("no wallet moves in a set-off", () => {
    const plan = planOffset([due({ person: "R", direction: "lent", amount: 10, wallet: "bkash" }), due({ person: "R", direction: "borrowed", amount: 10, wallet: "cash" })], "R", t);
    assert.ok(!("error" in plan));
    assert.ok(plan.steps.every((s) => s.wallet === null));
  });
});
