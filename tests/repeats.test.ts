import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { covered, findRepeats, noteKey, type SpendRow } from "@/lib/repeats";

const row = (date: string, amount: number, category = "বিনোদন", note: string | null = "Netflix", fields: Partial<SpendRow> = {}): SpendRow => ({
  date,
  amount,
  category,
  sub: null,
  note,
  wallet: "bkash",
  ...fields,
});

const TODAY = "2026-12-23";

describe("noteKey", () => {
  it("leaves out tags, digits and marks", () => {
    assert.equal(noteKey("Netflix ডিসেম্বর ১২ #ott"), "netflix ডিসেম্বর");
    assert.equal(noteKey("NETFLIX!"), "netflix");
    assert.equal(noteKey(null), "");
  });
});

describe("findRepeats", () => {
  it("finds a bill paid every month, with its usual day and latest amount", () => {
    const found = findRepeats([row("2026-09-05", 800), row("2026-10-04", 800), row("2026-11-06", 800), row("2026-12-05", 850)], TODAY);
    assert.equal(found.length, 1);
    assert.equal(found[0].amount, 850);
    assert.equal(found[0].day, 5);
    assert.equal(found[0].months, 4);
    assert.equal(found[0].paidThisMonth, true);
    assert.equal(found[0].wallet, "bkash");
  });

  it("needs three months", () => {
    assert.equal(findRepeats([row("2026-11-05", 800), row("2026-12-05", 800)], TODAY).length, 0);
  });

  it("allows one missed month, not two", () => {
    assert.equal(findRepeats([row("2026-09-05", 800), row("2026-11-05", 800), row("2026-12-05", 800)], TODAY).length, 1);
    assert.equal(findRepeats([row("2026-08-05", 800), row("2026-11-05", 800), row("2026-12-05", 800)], TODAY).length, 0);
  });

  it("leaves out one that stopped", () => {
    assert.equal(findRepeats([row("2026-07-05", 800), row("2026-08-05", 800), row("2026-09-05", 800)], TODAY).length, 0);
  });

  it("leaves out everyday spending", () => {
    const fares = ["09", "10", "11", "12"].flatMap((m) => ["03", "10", "17"].map((d) => row(`2026-${m}-${d}`, 60, "যাতায়াত", "রিকশা")));
    assert.equal(findRepeats(fares, TODAY).length, 0);
  });

  it("counts only amounts near the usual one", () => {
    const found = findRepeats([row("2026-10-05", 500, "বিল", "ইন্টারনেট"), row("2026-11-05", 500, "বিল", "ইন্টারনেট"), row("2026-12-05", 500, "বিল", "ইন্টারনেট"), row("2026-12-10", 3000, "বিল", "ইন্টারনেট")], TODAY);
    assert.equal(found.length, 1);
    assert.equal(found[0].amount, 500);
  });

  it("matches notes written a little differently, and tells this month apart", () => {
    const found = findRepeats([row("2026-09-28", 299, "বিল", "GP প্যাক ৩০৳"), row("2026-10-27", 299, "বিল", "gp প্যাক"), row("2026-11-28", 299, "বিল", "GP প্যাক!")], TODAY);
    assert.equal(found.length, 1);
    assert.equal(found[0].paidThisMonth, false);
    assert.equal(found[0].day, 28);
  });

  it("leaves out what a repeating entry already covers", () => {
    const rows = [row("2026-10-05", 800), row("2026-11-05", 800), row("2026-12-05", 800)];
    assert.equal(findRepeats(rows, TODAY, [{ kind: "expense", category: "বিনোদন", amount: 820 }]).length, 0);
    assert.equal(findRepeats(rows, TODAY, [{ kind: "income", category: "বিনোদন", amount: 800 }]).length, 1);
  });

  it("puts the biggest first", () => {
    const rows = ["10", "11", "12"].flatMap((m) => [row(`2026-${m}-05`, 800), row(`2026-${m}-01`, 15_000, "বাসা ভাড়া", null)]);
    assert.deepEqual(findRepeats(rows, TODAY).map((r) => r.category), ["বাসা ভাড়া", "বিনোদন"]);
  });
});

describe("covered", () => {
  it("is the same category at about the same amount", () => {
    assert.equal(covered({ category: "বিল", amount: 1000 }, [{ kind: "expense", category: "বিল", amount: 1100 }]), true);
    assert.equal(covered({ category: "বিল", amount: 1000 }, [{ kind: "expense", category: "বিল", amount: 1300 }]), false);
  });
});
