# ARTEX 2.0 Reporting Reliability Checks

Run these commands from the repository root with Node 24, Docker with the Compose plugin and OpenSSL 3. On Windows the certificate helper uses Git for Windows’ bundled OpenSSL under Program Files. On Linux it uses `openssl` on PATH.

```sh
node --test testing/release/reliability/load.test.mjs
node reporting/test-install.mjs --tls
node reporting/test-install.mjs --load
```

Both installation modes build the [standalone reporting image](../../../reporting/Dockerfile) and start a unique [managed installation](../../../compose.reporting-managed.yml) on loopback with a separate [patched PostgreSQL 16.16 build](../../../docs/dependency-remediation.md), temporary credentials and a fresh data volume. The harness removes its project and volume when it finishes. Initial image builds can require dependency downloads. The test clients accept no site URL or operator credentials.

## Get the Matching Checkout

Use the reviewed revision of this fork. If you need a local checkout, start with these commands.

```sh
git clone https://github.com/slackspac3/ARTEX-2.0.git
cd ARTEX-2.0
```

## TLS and Reverse Proxy Compatibility

The local HTTPS proxy uses an ephemeral certificate for loopback. The client explicitly validates that certificate and the hostname. Separate negative tests require rejection of an untrusted certificate, a hostname mismatch, unexpected Host, cross-origin logout and direct application access without the trusted protocol header.

The proxy replaces forwarding headers, maps the temporary loopback origin to the installation’s configured test origin and talks HTTP to the same-host reporting port. The check verifies response security headers, first sign-in, protected cookies, authenticated access, logout and invalidation of the old session.

These results cover a local TLS terminator. A production certificate chain, DNS records, corporate reverse proxy and its network boundaries require separate deployment checks.

## Sustained Load and Reliability

Each local reviewer creates a distinct synthetic Harbor Relay draft. The test compares both the list and each reviewer’s own record with expected values before, during and after load. Responses must be authenticated, successful, marked for no caching and match the complete expected JSON. A timeout, response error or data mismatch fails the run.

| Setting | Default | Accepted Range |
| --- | ---: | ---: |
| `ARTEX_QA_SECONDS` | 60 | 10 to 600 |
| `ARTEX_QA_CLIENTS` | 4 | 2 to 8 |
| `ARTEX_QA_P95_MS` | 1500 | 1 to 5000 |
| `ARTEX_QA_MAX_MS` | 5000 | 1 to 15000 |

The [CI workflow](../../../.github/workflows/artex-ci.yml) measures 60 seconds on ordinary runs and 300 seconds on scheduled runs. The p95 limit must be at most the maximum. Each client alternates list and detail requests, targeting at most ten reads per second. Every client must exercise both routes. The run needs at least one request per second per client on average across the workload and zero errors. The nearest-rank p95 and maximum include HTTPS reads, response parsing and comparison. Setup, warm-up, pacing pauses and the final comparisons are excluded.

The job logs numeric results as JSON under `load` including the error percentage. GitHub step outputs include `load_clients`, `load_seconds`, `load_requests`, `load_errors`, `load_p95_us` and `load_max_us`. Durations ending in `_us` are microseconds. These numbers describe bounded local reads on a shared runner. They cannot establish production capacity, behavior during failover, write scalability or recovery time.

## Troubleshooting

- If certificate generation fails, confirm the OpenSSL installation and access to a private temporary directory. Keep TLS validation enabled.
- If installation times out, check Docker readiness and available CPU and memory. Reproduce under comparable conditions before adjusting budgets.
- If an integrity or latency assertion fails, inspect the status and JSON metrics in the job log. A short local run can help diagnose a problem. Keep the original failing result with any rerun for release review.
