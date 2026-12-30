import assert from "node:assert/strict";
import test from "node:test";
import { evaluate, settings } from "./load.mjs";

const budget = { seconds: 10, clients: 2, p95Ms: 50, maxMs: 100 };
const samples = Array.from({ length: 20 }, (_, index) => ({
  key: Math.floor(index / 2) % 2 + "/" + index % 2, duration: 50000, valid: true,
}));
const slow = duration => ({ key: "1/1", valid: true, duration });

test("duration, concurrency and latency budgets are bounded positive integers", () => {
  assert.equal(settings({}).seconds, 60);
  assert.equal(settings({ ARTEX_QA_CLIENTS: "8" }).clients, 8);
  for (const key of ["ARTEX_QA_SECONDS", "ARTEX_QA_CLIENTS", "ARTEX_QA_P95_MS", "ARTEX_QA_MAX_MS"]) {
    for (const value of ["", "0", "-1", "2.5", "10s", "20000"]) {
      assert.throws(() => settings({ [key]: value }));
    }
  }
  assert.throws(() => settings({ ARTEX_QA_MAX_MS: "10" }));
});

test("nearest-rank p95 and maximum budgets both apply, including at the boundary", () => {
  const edge = evaluate([...samples.slice(1), slow(100000)], budget);
  assert.equal(edge.passed, true);
  assert.equal(edge.p95_us, 50000);
  assert.equal(edge.max_us, 100000);
  assert.equal(evaluate([...samples.slice(2), slow(50001), slow(50001)], budget).passed, false);
  assert.equal(evaluate([...samples, slow(100001)], budget).passed, false);
});

test("any incorrect result, missing route or insufficient sample count fails the check", () => {
  const failed = evaluate([{ ...samples[0], valid: false }, ...samples.slice(1)], budget);
  assert.equal(failed.passed, false);
  assert.equal(failed.error_rate_pct, 5);
  assert.equal(evaluate([], budget).passed, false);
  assert.equal(evaluate(samples.slice(1), budget).passed, false);
  assert.equal(evaluate(samples.map(sample => ({ ...sample, key: "0/0" })), budget).passed, false);
});
