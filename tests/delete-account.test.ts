import { test } from "node:test";
import assert from "node:assert/strict";
import { isDeleteWord } from "../src/lib/delete-account";

test("takes the confirming word in either language, spaces and case aside", () => {
  assert.equal(isDeleteWord("মুছে ফেলুন"), true);
  assert.equal(isDeleteWord("  মুছে   ফেলুন "), true);
  assert.equal(isDeleteWord("DELETE"), true);
  assert.equal(isDeleteWord("delete"), true);
});

test("refuses anything else", () => {
  assert.equal(isDeleteWord(""), false);
  assert.equal(isDeleteWord("মুছে"), false);
  assert.equal(isDeleteWord("DELETE ME"), false);
  assert.equal(isDeleteWord(undefined), false);
});
