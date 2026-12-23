import { test } from "node:test";
import assert from "node:assert/strict";
import { nameIn, readBill, readNames, readPayer, readTweak } from "../src/lib/split-talk";

test("reads the amount and what it was for, in either digits", () => {
  assert.deepEqual(readBill("রাতের খাবার ১,২৫০ টাকা"), { total: 1250, title: "রাতের খাবার" });
  assert.deepEqual(readBill("৳ 480.50 picnic"), { total: 480.5, title: "picnic" });
  assert.deepEqual(readBill("১২০০"), { total: 1200, title: "" });
  assert.equal(readBill("রাতের খাবার"), null);
  assert.equal(readBill("০ টাকা"), null);
});

test("reads names typed with commas, or said one after another", () => {
  assert.deepEqual(readNames("রাফি, সুমি আর তানভীর"), { names: ["রাফি", "সুমি", "তানভীর"], meIn: true });
  assert.deepEqual(readNames("রাফি সুমি তানভীর"), { names: ["রাফি", "সুমি", "তানভীর"], meIn: true });
  assert.deepEqual(readNames("রাফি হাসান, সুমি"), { names: ["রাফি হাসান", "সুমি"], meIn: true });
  assert.deepEqual(readNames("আমি, রাফি, রাফি"), { names: ["রাফি"], meIn: true });
  assert.deepEqual(readNames("আমি ছাড়া রাফি ও সুমি"), { names: ["রাফি", "সুমি"], meIn: false });
});

test("finds the longest name that fits", () => {
  assert.equal(nameIn("রাফিয়া দিয়েছে", ["রাফি", "রাফিয়া"]), "রাফিয়া");
  assert.equal(nameIn("কেউ না", ["রাফি"]), null);
});

test("reads who paid", () => {
  const people = ["রাফি", "সুমি"];
  assert.deepEqual(readPayer("আমি", people), { kind: "me" });
  assert.deepEqual(readPayer("সুমি দিয়েছে", people), { kind: "one", name: "সুমি" });
  assert.deepEqual(readPayer("কয়েকজন মিলে", people), { kind: "many" });
  assert.deepEqual(readPayer("I paid", people), { kind: "me" });
  assert.equal(readPayer("জানি না", people), null);
});

test("reads a change to the shares", () => {
  const people = ["রাফি", "সুমি"];
  assert.deepEqual(readTweak("সুমি দ্বিগুণ", people), { kind: "times", who: "সুমি", by: 2 });
  assert.deepEqual(readTweak("রাফি অর্ধেক", people), { kind: "times", who: "রাফি", by: 0.5 });
  assert.deepEqual(readTweak("আমি তিনগুণ", people), { kind: "times", who: null, by: 3 });
  assert.deepEqual(readTweak("সমান করো", people), { kind: "equal" });
  assert.equal(readTweak("দ্বিগুণ", people), null);
  assert.equal(readTweak("ঠিক আছে", people), null);
});
