# ARTEX 2.0 Model Timings

## Access and Workspace Boundaries

A signed-in client can check `capabilities.model_telemetry_v1` in
`GET /api/health` before requesting a timing sample. Treat a missing flag as
unsupported. Anonymous health checks return only `{"ok":true}`.

A panel session is required. In managed mode, the same browser must also
hold a valid Assurance Center Administrator session for the bound workspace.
A reporting account alone cannot obtain a sample. The server gets the
workspace from its configuration, checks the current database binding and
filters the sample in a single read-only snapshot. A client cannot select
another workspace. A task filter only narrows the result within that boundary.

The panel administrator can see timings across companies inside this one
workspace. Keep separate deployments for customers requiring separate
access boundaries. Unbound historical usage stays outside managed samples,
including rows created before enrolment. A newly enrolled workspace can
therefore show an empty timing sample while older usage totals remain.

## Resource and Cost Review

[AI Governance](ai-governance.md) aggregates a time window for review. The timing endpoint below returns a bounded sample. Different totals can be expected. A cost estimate uses the rates entered locally and does not represent an invoice.

## Reading a Sample

`GET /api/llm/telemetry?hours=6` uses the current bearer session. The default
window is one hour. The other options are 6 and 24 hours. Add `task_id` to
select one positive decimal task ID. An unknown, malformed or repeated filter returns
400. Both health and timing responses prohibit caching. Expect 401 for
missing access. A workspace mismatch, database error or timeout can return 503.
Confirm the workspace binding and database health before retrying.
The window ends at `sampled_at` and uses the database clock that timestamps
usage records.

The response includes `sampled_at`, `hours`, `sample_limit` (200), `items`,
`summary`, `providers` and `ttft_definition`. Items come from the usage ledger,
newest first, with ties broken by descending row ID. Each item includes its
ID, timestamp, task ID, model, status, input and output token counts, total
latency and time to first output. The endpoint does not load message bodies,
profile names or provider URLs. It works with body recording disabled.

- `latency_ms` measures the whole call. `ttft_ms` measures from recorder call
  start to the first nonempty text, thinking, tool name or tool input event.
  Empty deltas and usage updates do not start the measurement. A measured
  zero means output arrived within the first millisecond.
- Historical rows, non-streaming calls and streams that end before any
  output have a null `ttft_ms`. A stream that fails after emitting output
  keeps its measurement and counts as an error. This includes Anthropic and
  OpenAI Responses streams that end without a terminal event.
- `summary` describes the returned sample. `calls` and `errors` count all
  applicable rows. Only measured values contribute to `ttft_samples`,
  `average_ms`, `p50_ms` and `p95_ms`. Percentiles use linear interpolation
  between ranked values. The three statistics are null without samples.
- `providers` groups the same sample by recorded model name, sorted by call
  count descending and then by model name. Different providers using the
  same model name share a group. Empty samples return two empty arrays.

For example, 12 calls with 8 measured first outputs and 2 errors means the
percentiles use 8 measurements. Some errors may have produced timed output.
The first event can precede visible text. A short response time does not
establish the quality, accuracy or evidence basis of a result. See
[Prompt Size Warnings](local-models.md#prompt-size-warnings) for the
separate prompt size estimate.

## Upgrade

Back up the database before an upgrade. The migrations add nullable
`ttft_ms` and `timing_workspace` columns to `llm_usage`. Each addition
requires a brief exclusive lock and limits the lock wait to two seconds
or the existing shorter timeout. Retry startup when any blocking transaction
has completed. The migrations skip existing columns and leave earlier
rows unassigned. Do not copy historical rows into a different workspace.

The API, recorder and policy checks derive from
[upstream #2654](https://github.com/BaaRai/ARTEX/pull/2654) with workspace
binding and stricter query validation added in the fork.
