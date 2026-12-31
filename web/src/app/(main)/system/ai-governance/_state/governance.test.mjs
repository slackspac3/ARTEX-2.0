import { estimateCost, readSnapshot } from "./governance.ts";
import assert from "node:assert/strict";
import test from "node:test";

const filter = { days: 30, hours: 24 };
function sample() {
  return {
    ...filter,
    sampled_at: "2026-01-02T01:02:03.123456Z",
    retention: {
      sessions: 8,
      requests: 13,
      running: 1,
      unknown_age: 2,
      under_7d: 1,
      from_7d: 2,
      from_30d: 2,
      from_90d: 1,
      review_count: 2,
      stored_bytes: 700,
    },
    usage: {
      calls: 2,
      errors: 1,
      models: 1,
      input_tokens: 500000,
      output_tokens: 200000,
      cache_read: 200000,
      cache_write: 100000,
      latency_samples: 2,
      average_latency_ms: 0,
      ttft_samples: 0,
      average_ttft_ms: null,
    },
  };
}

test("Both governance views keep only the reviewed aggregates and distinguish zero from missing timing", () => {
  const value = sample();
  value.retention.prompt = "private";
  value.usage.model = "private";
  value.workspace = "private";
  const parsed = readSnapshot(value, filter);
  assert(!JSON.stringify(parsed).includes("private"));
  assert.equal(parsed.usage.average_latency_ms, 0);
  assert.equal(parsed.usage.average_ttft_ms, null);
  assert.equal(parsed.retention.unknown_age, 2);
});

test("Incomplete or mismatched snapshots cannot turn into empty or cross-window results", () => {
  for (const patch of [{ hours: 1 }, { days: 90 }, { sampled_at: "invalid" }, { usage: {} }, { retention: null }]) {
    assert.throws(() => readSnapshot({ ...sample(), ...patch }, filter));
  }
  for (const patch of [
    { unknown_age: 3 },
    { sessions: -1 },
    { stored_bytes: Number.MAX_VALUE },
    { review_count: 4 },
    { running: 7 },
  ]) {
    const value = sample();
    Object.assign(value.retention, patch);
    assert.throws(() => readSnapshot(value, filter));
  }
  for (const patch of [
    { calls: 0 },
    { errors: 3 },
    { latency_samples: 0 },
    { ttft_samples: 1 },
    { average_latency_ms: NaN },
    { average_ttft_ms: 0 },
  ]) {
    const value = sample();
    Object.assign(value.usage, patch);
    assert.throws(() => readSnapshot(value, filter));
  }
});

test("Cost estimate uses separate USD rates per million tokens and never adds cache twice", () => {
  const { usage } = sample();
  assert.equal(estimateCost(usage, "2.5", "10"), 3.25);
  assert.equal(estimateCost(usage, "0", "0"), 0);
  for (const invalid of ["", "  ", "-1", "NaN", "Infinity", "1e308"]) {
    assert.equal(estimateCost(usage, invalid, "2"), null);
    assert.equal(estimateCost(usage, "2", invalid), null);
  }
});
