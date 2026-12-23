import { test } from "node:test";
import assert from "node:assert/strict";
import { bizMonth, bizParties, bizTrend, cleanParty, knownParties, needsParty, openCredit, partyKey, partyLines, type BizEntry } from "../src/lib/business";

let n = 0;
const e = (kind: BizEntry["kind"], amount: number, date: string, party: string | null = null, credit = false): BizEntry => ({ id: String(++n), kind, amount, party, credit, note: null, date });

const BOOK: BizEntry[] = [
  e("sale", 5000, "2026-12-01"),
  e("sale", 1200, "2026-12-03", "করিম ভাই", true),
  e("cost", 3000, "2026-12-02", "রহিম ট্রেডার্স", true),
  e("cost", 800, "2026-12-05"),
  e("got", 500, "2026-12-10", "করিম ভাই "),
  e("paid", 1000, "2026-12-12", "রহিম ট্রেডার্স"),
  e("sale", 2000, "2026-11-20"),
];

test("a party's name is tidied, one however it is spelled", () => {
  assert.equal(cleanParty("  করিম   ভাই "), "করিম ভাই");
  assert.equal(partyKey("Rahim "), partyKey("rahim"));
  assert.equal(cleanParty(null), "");
});

test("credit and paying back need a party", () => {
  assert.equal(needsParty("sale", false), false);
  assert.equal(needsParty("sale", true), true);
  assert.equal(needsParty("got", false), true);
  assert.equal(needsParty("paid", false), true);
});

test("the month: profit counts credit, cash counts money that moved", () => {
  const m = bizMonth(BOOK, "2026-12");
  assert.equal(m.sales, 6200);
  assert.equal(m.costs, 3800);
  assert.equal(m.profit, 2400);
  assert.equal(m.creditSales, 1200);
  assert.equal(m.creditCosts, 3000);
  // 5,000 cash sale + 500 paid back; 800 cash cost + 1,000 paid to the supplier.
  assert.equal(m.cashIn, 5500);
  assert.equal(m.cashOut, 1800);
  assert.equal(m.count, 6);
});

test("the trend: oldest first, ending with the month", () => {
  const tr = bizTrend(BOOK, "2026-12", 3);
  assert.deepEqual(tr.map((x) => [x.month, x.sales]), [["2026-10", 0], ["2026-11", 2000], ["2026-12", 6200]]);
});

test("what each party owes, each way", () => {
  const parties = bizParties(BOOK);
  const karim = parties.find((p) => p.key === partyKey("করিম ভাই"))!;
  assert.equal(karim.owed, 700);
  assert.equal(karim.owes, 0);
  assert.equal(karim.last, "2026-12-10");
  const rahim = parties.find((p) => p.key === partyKey("রহিম ট্রেডার্স"))!;
  assert.equal(rahim.owes, 2000);
  const open = openCredit(parties);
  assert.equal(open.getTotal, 700);
  assert.equal(open.payTotal, 2000);
  assert.deepEqual(open.toGet.map((p) => p.name), ["করিম ভাই"]);
});

test("older lines come in as a carry", () => {
  const parties = bizParties(BOOK, [{ name: "করিম ভাই", owed: 300, owes: 0, last: "2025-06-01" }, { name: "Salam", owed: 150, owes: 0, last: "2025-05-01" }]);
  assert.equal(parties.find((p) => p.key === partyKey("করিম ভাই"))!.owed, 1000);
  assert.equal(parties.find((p) => p.key === "salam")!.owed, 150);
});

test("paid back more than owed shows as paid ahead, not as owed", () => {
  const parties = bizParties([e("sale", 100, "2026-12-01", "A", true), e("got", 150, "2026-12-02", "A")]);
  assert.equal(parties[0].owed, -50);
  assert.equal(openCredit(parties).toGet.length, 0);
});

test("a party's lines, newest first; the names, latest used first", () => {
  assert.deepEqual(partyLines(BOOK, partyKey("করিম ভাই")).map((x) => x.kind), ["got", "sale"]);
  assert.deepEqual(knownParties(BOOK), ["রহিম ট্রেডার্স", "করিম ভাই"]);
});
