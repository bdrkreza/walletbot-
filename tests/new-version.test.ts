import { test } from "node:test";
import assert from "node:assert/strict";
import { isStaleAppError } from "../src/lib/new-version";

test("errors of an old version against a new server are told apart", () => {
  assert.ok(isStaleAppError({ name: "ChunkLoadError", message: "Loading chunk 123 failed." }));
  assert.ok(isStaleAppError(new Error("Loading CSS chunk 7 failed")));
  assert.ok(isStaleAppError(new TypeError("Failed to fetch dynamically imported module: /_next/static/chunks/a.js")));
  assert.ok(isStaleAppError(new Error('Failed to find Server Action "7f3a". This request might be from an older or newer deployment.')));
  assert.ok(isStaleAppError("Loading chunk 5 failed"));
});

test("an ordinary failure is not one", () => {
  assert.ok(!isStaleAppError(new TypeError("Failed to fetch")));
  assert.ok(!isStaleAppError(new Error("Couldn't save")));
  assert.ok(!isStaleAppError(null));
});
