import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { aiSpeed, type AiTimingRow } from "@/lib/ai-timing";

const row = (total_ms: number, ai_ms: number, tries: AiTimingRow["tries"], provider: string | null = tries.find((x) => !x.error)?.name ?? null): AiTimingRow => ({
  at: "2026-12-22T10:00:00Z",
  kind: "text",
  provider,
  total_ms,
  ai_ms,
  tries,
});

describe("AI speed report (aiSpeed)", () => {
  test("nothing measured: zeros, no providers", () => {
    assert.deepEqual(aiSpeed([]), { count: 0, unanswered: 0, total: { median: 0, p90: 0 }, overhead: 0, providers: [] });
  });

  test("usual and slow waits: the middle one, and the one 9 in 10 are under", () => {
    const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => row(s * 1000, s * 1000 - 300, [{ name: "groq", ms: s * 1000 - 300 }]));
    const s = aiSpeed(rows);
    assert.equal(s.count, 10);
    assert.equal(s.total.median, 5000);
    assert.equal(s.total.p90, 9000);
    assert.equal(s.overhead, 300);
  });

  test("each provider's own time, failures counted by why, busiest first", () => {
    const s = aiSpeed([
      row(1200, 1000, [{ name: "groq", ms: 1000 }]),
      row(1400, 1200, [{ name: "groq", ms: 1200 }]),
      row(5000, 4800, [{ name: "groq", ms: 300, error: "rate_limited" }, { name: "gemini", ms: 4500 }]),
      row(9500, 9300, [{ name: "groq", ms: 9000, error: "timeout" }, { name: "gemini", ms: 200, error: "failed" }], null),
    ]);
    assert.equal(s.unanswered, 1);
    assert.deepEqual(s.providers.map((p) => p.provider), ["groq", "gemini"]);
    const [groq, gemini] = s.providers;
    assert.equal(groq.answered, 2);
    assert.equal(groq.median, 1000);
    assert.deepEqual(groq.failed, { rate_limited: 1, timeout: 1 });
    assert.equal(gemini.answered, 1);
    assert.equal(gemini.median, 4500);
    assert.deepEqual(gemini.failed, { failed: 1 });
  });

  test("a provider that only failed is listed with no answers", () => {
    const [p] = aiSpeed([row(500, 400, [{ name: "claude", ms: 400, error: "failed" }], null)]).providers;
    assert.equal(p.answered, 0);
    assert.equal(p.median, 0);
  });
});
