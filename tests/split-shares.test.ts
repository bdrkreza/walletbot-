import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { addsUp, equalParts, splitShares } from "@/lib/split-shares";

const cents = (n: number) => Math.round(n * 100);

describe("equal parts", () => {
  test("the leftover paisa go to the first parts", () => {
    assert.deepEqual(equalParts(100, 3), [33.34, 33.33, 33.33]);
    assert.deepEqual(equalParts(10.01, 2), [5.01, 5]);
  });

  test("always add up to the total, and differ by at most a paisa", () => {
    for (const total of [1, 99.99, 100, 333.33, 1000, 1234.56, 0.05, 99999.99]) {
      for (let n = 1; n <= 30; n++) {
        const parts = equalParts(total, n);
        assert.equal(parts.length, n);
        assert.equal(parts.reduce((s, x) => s + cents(x), 0), cents(total), `${total} in ${n}`);
        assert.ok(cents(Math.max(...parts)) - cents(Math.min(...parts)) <= 1, `${total} in ${n}`);
      }
    }
  });
});

describe("everyone's share (splitShares)", () => {
  test("equal, with me in: my part first, and the server would take it", () => {
    const s = splitShares(1000, 3, { meIn: true, equal: true });
    assert.deepEqual(s, { mine: 250, others: [250, 250, 250] });
    assert.ok(addsUp(1000, s.mine, s.others));
  });

  test("equal, for the others only: nothing is mine", () => {
    const s = splitShares(1000, 3, { meIn: false, equal: true });
    assert.equal(s.mine, 0);
    assert.deepEqual(s.others, [333.34, 333.33, 333.33]);
    assert.ok(addsUp(1000, s.mine, s.others));
  });

  test("typed parts leave me the rest", () => {
    const s = splitShares(1000, 2, { meIn: true, equal: false, typed: [300, 199.995] });
    assert.deepEqual(s.others, [300, 200]);
    assert.equal(s.mine, 500);
    assert.ok(addsUp(1000, s.mine, s.others));
  });

  test("typed parts over the total leave me below 0, which the form refuses", () => {
    assert.ok(splitShares(500, 2, { meIn: true, equal: false, typed: [300, 300] }).mine < 0);
  });

  test("a part not typed yet is 0", () => {
    assert.deepEqual(splitShares(500, 2, { meIn: true, equal: false, typed: [100, null] }).others, [100, 0]);
  });

  test("no total yet, or nobody: all 0", () => {
    assert.deepEqual(splitShares(null, 2, { meIn: true, equal: true }), { mine: 0, others: [0, 0] });
    assert.deepEqual(splitShares(0, 2, { meIn: true, equal: true }), { mine: 0, others: [0, 0] });
    assert.deepEqual(splitShares(500, 0, { meIn: true, equal: true }), { mine: 0, others: [] });
  });
});

describe("the server's check (addsUp)", () => {
  test("a paisa off is refused", () => {
    assert.ok(!addsUp(100, 33.33, [33.33, 33.33]));
    assert.ok(addsUp(100, 33.34, [33.33, 33.33]));
  });

  test("sums that float a little still add up", () => {
    assert.ok(addsUp(0.3, 0.1, [0.2]));
  });
});
