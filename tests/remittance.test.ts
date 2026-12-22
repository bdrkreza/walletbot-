import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { t } from "./helpers";
import { inTaka, lastRates, remitNote, remitSummary, type Remittance } from "@/lib/remittance";

const remit = (fields: Partial<Remittance>): Remittance => ({
  id: "r",
  sender: "Abbu",
  currency: "USD",
  fx: 100,
  rate: 122,
  incentive: 0.025,
  date: "2026-12-01",
  wallet: "bank",
  tx: null,
  ...fields,
});

describe("a remittance in taka", () => {
  it("adds the incentive on the taka", () => {
    assert.deepEqual(inTaka(500, 122.5, 0.025), { taka: 61_250, incentive: 1_531.25, total: 62_781.25 });
  });
  it("adds nothing without an incentive", () => {
    assert.deepEqual(inTaka(1000, 32.4, 0), { taka: 32_400, incentive: 0, total: 32_400 });
  });
});

describe("the remittances added up (remitSummary)", () => {
  const list = [
    remit({ id: "1", fx: 500, rate: 122, date: "2026-07-10" }),
    remit({ id: "2", fx: 500, rate: 124, date: "2026-11-10", sender: " abbu " }),
    remit({ id: "3", currency: "SAR", fx: 1000, rate: 32.5, incentive: 0, date: "2026-12-05", sender: "Bhaiya" }),
    remit({ id: "4", fx: 999, rate: 120, date: "2026-06-30" }),
  ];
  const s = remitSummary(list, "2026-07-01", "2027-06-30");

  it("counts only the days asked for", () => {
    assert.equal(s.count, 3);
    assert.equal(s.taka, 61_000 + 62_000 + 32_500);
    assert.equal(s.incentive, 1_525 + 1_550);
  });
  it("gives each currency's average rate", () => {
    assert.deepEqual(s.currencies[0], { code: "USD", fx: 1000, taka: 123_000, rate: 123 });
    assert.deepEqual(s.currencies[1], { code: "SAR", fx: 1000, taka: 32_500, rate: 32.5 });
  });
  it("puts one sender's remittances together, however the name was typed", () => {
    assert.equal(s.senders.length, 2);
    assert.equal(s.senders[0].count, 2);
    assert.equal(s.senders[0].total, 62_525 + 63_550);
  });
  it("knows each currency's latest rate", () => {
    assert.deepEqual(lastRates(list), { SAR: 32.5, USD: 124 });
  });
});

describe("the entry's note", () => {
  it("says who, how much, at what and the incentive", () => {
    assert.equal(remitNote(remit({ fx: 500, rate: 122.5 }), t), "Abbu · $500 × ৳122.5 + 2.5% incentive");
    assert.equal(remitNote(remit({ sender: "", currency: "SAR", fx: 1000, rate: 32.5, incentive: 0 }), t), "SAR 1000 × ৳32.5");
  });
});
