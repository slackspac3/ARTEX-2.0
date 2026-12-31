export const retentionDays = [7, 30, 90] as const;
export const usageHours = [1, 6, 24] as const;

const retentionKeys = [
  "sessions",
  "requests",
  "running",
  "under_7d",
  "from_7d",
  "from_30d",
  "from_90d",
  "unknown_age",
  "review_count",
  "stored_bytes",
] as const;
const usageKeys = [
  "calls",
  "errors",
  "input_tokens",
  "output_tokens",
  "cache_read",
  "cache_write",
  "latency_samples",
  "ttft_samples",
  "models",
] as const;

export type GovernanceFilter = {
  days: (typeof retentionDays)[number];
  hours: (typeof usageHours)[number];
};

type Retention = Record<(typeof retentionKeys)[number], number>;
type Usage = Record<(typeof usageKeys)[number], number> & {
  average_latency_ms: number | null;
  average_ttft_ms: number | null;
};

export interface GovernanceSnapshot extends GovernanceFilter {
  sampled_at: string;
  retention: Retention;
  usage: Usage;
}

function counts<K extends string>(raw: Record<string, unknown>, keys: readonly K[]): Record<K, number> {
  const result = {} as Record<K, number>;
  for (const key of keys) {
    const n = raw[key];
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) throw new Error("Invalid counter");
    result[key] = n;
  }
  return result;
}

function average(samples: number, value: unknown) {
  if (samples === 0 && value === null) return null;
  if (samples > 0 && typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  throw new Error("Inconsistent timing sample");
}

// Keep only aggregate fields. A missing counter or stale window must never appear as a measured zero.
export function readSnapshot(raw: unknown, filter: GovernanceFilter): GovernanceSnapshot {
  const obj = raw as Record<string, unknown>;
  if (
    obj?.days !== filter.days ||
    obj.hours !== filter.hours ||
    typeof obj.sampled_at !== "string" ||
    !Number.isFinite(Date.parse(obj.sampled_at))
  ) {
    throw new Error("Invalid governance window");
  }
  const r = counts(obj.retention as Record<string, unknown>, retentionKeys);
  const eligibleAge = r.from_90d + (filter.days <= 30 ? r.from_30d : 0) + (filter.days === 7 ? r.from_7d : 0);
  if (
    r.sessions !== r.under_7d + r.from_7d + r.from_30d + r.from_90d + r.unknown_age ||
    r.review_count > eligibleAge ||
    r.review_count + r.running > r.sessions
  ) {
    throw new Error("Inconsistent session counts");
  }
  const usage = obj.usage as Record<string, unknown>;
  const u = counts(usage, usageKeys);
  if (Math.max(u.errors, u.models, u.latency_samples, u.ttft_samples) > u.calls) {
    throw new Error("Inconsistent usage counts");
  }
  return {
    ...filter,
    sampled_at: new Date(obj.sampled_at).toISOString(),
    retention: r,
    usage: {
      ...u,
      average_latency_ms: average(u.latency_samples, usage.average_latency_ms),
      average_ttft_ms: average(u.ttft_samples, usage.average_ttft_ms),
    },
  };
}

// Both rates are supplied by the user in USD per million tokens. Cache counts are already in input.
export function estimateCost(usage: Pick<Usage, "input_tokens" | "output_tokens">, input: string, output: string) {
  if (!input.trim() || !output.trim()) return null;
  const rates = [input, output].map(Number);
  if (rates.some((rate) => !Number.isFinite(rate) || rate < 0)) return null;
  const cost = (rates[0] * usage.input_tokens + rates[1] * usage.output_tokens) / 1_000_000;
  return Number.isFinite(cost) ? cost : null;
}
