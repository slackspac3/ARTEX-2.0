import { isDeepStrictEqual } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";

const limits = {
  ARTEX_QA_SECONDS: [60, 10, 600],
  ARTEX_QA_CLIENTS: [4, 2, 8],
  ARTEX_QA_P95_MS: [1500, 1, 5000],
  ARTEX_QA_MAX_MS: [5000, 1, 15000],
};

export function settings(env) {
  const [seconds, clients, p95Ms, maxMs] = Object.entries(limits).map(([name, [fallback, min, max]]) => {
    const value = env[name] ?? String(fallback);
    if (!/^[1-9]\d*$/.test(value) || Number(value) < min || Number(value) > max) {
      throw new Error(name + " must be an integer from " + min + " to " + max);
    }
    return Number(value);
  });
  if (p95Ms > maxMs) throw new Error("The p95 budget must not exceed the maximum budget");
  return { seconds, clients, p95Ms, maxMs };
}

export function evaluate(records, budget) {
  const { seconds, clients, p95Ms, maxMs } = budget;
  const latencies = records.map(record => record.duration).sort((a, b) => a - b);
  const errors = records.filter(record => !record.valid).length;
  const count = records.length;
  const p95 = latencies[Math.ceil(count * 0.95) - 1];
  const max = latencies.at(-1);
  // Every principal must have sampled both endpoints during the window.
  const covered = new Set(records.map(record => record.key)).size === clients * 2;
  const passed = covered && count >= clients * seconds && errors === 0 &&
    p95 <= p95Ms * 1000 && max <= maxMs * 1000;
  return {
    passed, clients, seconds, requests: count, errors,
    error_rate_pct: count ? Number((100 * errors / count).toFixed(3)) : 100,
    p95_us: p95 ?? null, max_us: max ?? null,
    p95_budget_ms: p95Ms, max_budget_ms: maxMs,
  };
}

export async function measure(readers, budget) {
  const records = [];
  const end = performance.now() + budget.seconds * 1000;
  await Promise.all(readers.map(async (routes, index) => {
    let next = index;
    while (performance.now() < end) {
      const route = next++ % routes.length;
      const { read, expected } = routes[route];
      const start = performance.now();
      let valid = false;
      try {
        valid = isDeepStrictEqual(await read(), expected);
      } catch {
        // Transport errors, timeouts, HTTP errors and invalid JSON all count.
        // No response data, cookies or request bodies enter the metrics.
      }
      const duration = Math.ceil((performance.now() - start) * 1000);
      records.push({ key: index + "/" + route, duration, valid });
      // Closed-loop pacing caps the load on a shared CI runner at ten
      // requests a second per reader. The sleep is excluded from latency.
      await sleep(Math.max(0, Math.min(100 - duration / 1000, end - performance.now())));
    }
  }));
  return evaluate(records, budget);
}
