# Repeating the Go Transport and Cooldown Tests

The [notification check](testing-coverage.md#read-the-results) runs in disposable Linux namespaces. The reporting latency check uses a separate loopback database and synthetic TLS clients. Neither test requires a corporate service.

For the fork’s isolated PostgreSQL, Chromium and permission checks, follow [Reproduce the Fork Checks](../CONTRIBUTING.md#reproduce-the-fork-checks). The [coverage guide](reporting-verification.md#how-to-read-skips) lists the expected conditional tests. The repeat runs below are additional checks.

Run these packages from the repository root with the Go version from `go.mod`.
The tests use local fixtures and require no live services or accounts.

```sh
go test -count=20 -shuffle=101 -cpu=1,4 -timeout=90s ./chatbridge ./mcphttp ./llmpool
go test -race -count=3 -shuffle=101 ./chatbridge ./mcphttp ./llmpool
```

In PowerShell, quote `'-cpu=1,4'`. The race detector needs a supported
platform with cgo and a C compiler. Use `-shuffle=on` to try another order
and replay the printed seed with `-shuffle=<seed>`. Repeat the whole package
first if a failure depends on a preceding test.

## Database Upgrade Fixtures

Use `openBeforeReporting` only for scratch tests that rewind migration history to a point before the reporting tables existed. It selects migrations by filename. The last upgrade must call `Open` with the full migration set. Keep ordinary installation and account tests on the full set throughout. The [database checks](reporting-verification.md#database-upgrade-checks) cover the distinction.

## Fixture Boundaries

- `newLocalMCPServer` owns its loopback listener and scopes the environment
  change with `t.Setenv`. Keep tests using it serial. The suite should also
  pass when the parent environment sets `ARTEX_MCP_ALLOW_LOCAL=0`.
- The MCP timeout test performs discovery over loopback. A delayed in-memory
  response then exercises the client's deadline on the `testing/synctest`
  clock. Keep real network I/O outside that clock.
- Telegram cancellation starts when the fixture receives the poll. The
  five-second timer bounds a failure. The same fixture can abort its own
  response to produce a transport error without relying on an unused port.
- The model pool tests check the breaker one nanosecond before expiry and
  at expiry using virtual time. The callback test probes the registry lock
  directly so its result is independent of goroutine scheduling.
