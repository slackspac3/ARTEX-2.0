# Testing Coverage Dashboard

[Open ARTEX 2.0 CI](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml) · [Coverage and Limitations](reporting-verification.md#coverage-and-limitations) · [Reproduce the Checks](../CONTRIBUTING.md#reproduce-the-fork-checks)

Use the dashboard to decide whether a specific revision passed the automated checks. The totals count checks. They do not measure lines of code tested or certify production readiness.

## Find a Report

1. Open the workflow above. Choose the run for your commit on `main`, your pull request or your `v*` tag. The workflow also supports manual runs. For a pull request, verify the merge revision that Actions tested.
2. Check the result of Testing Coverage Dashboard and the run summary. Sign in to GitHub to view restricted logs and download artifacts.
3. Download `testing-coverage-<attempt>` from Artifacts. Extract it, verify the checksums and open `index.html`. The report works offline. All Results shows every row. Needs Review filters failed, skipped, cancelled or missing checks. Untested lists known gaps, including on a successful run.
4. Compare the revision and attempt with the run. Each attempt has its own artifact name. For a complete new report after a partial retry, rerun all jobs. Use `coverage.md` for review notes and `coverage.json` for automation.

The workflow requests 30 days of artifact retention. Keep the reviewed files and run URL together in your release records. A cancelled run or an early infrastructure failure can leave no report. Never rely on a previous green run for a different revision.

## Read the Results

| Check | Evidence Required for a Pass | Boundary |
| --- | --- | --- |
| Notification Isolation | Local DNS, HTTP and SMTP fixtures must allow explicit destinations, refuse protected destinations and reject an unsafe redirect. Both SMTP subtests must run. | Network and resolver files exist only in disposable Linux namespaces. No external delivery. |
| AI Explainability Regression | Six synthetic cases check simulated observations, uncertainty, attributed human decisions, OT impact, private citations and comparable public retests. | Deterministic review behavior. No live provider or model quality score. |
| Database Recovery | An actual PostgreSQL 16 dump is restored to a second empty project. Accounts, private records, approved JSON and history must survive. Session rows are excluded. | Same-version restore of synthetic data. No customer backup or production recovery objective. |
| Browser Compatibility | Chromium, Firefox and WebKit exercise the production reporting bundle, sign-in and workspace navigation with synthetic responses. | Engine tests on Linux. No physical mobile device or production proxy. |
| Authentication Security | Verify setup and session expiry, password changes, forced resets, administrator controls, invalidation and cookie behavior. | Disposable reporting accounts. Tests move expiry timestamps in test storage and simulate HTTPS headers. |
| Performance Testing | Four signed-in clients make 80 timed TLS reads of 64 synthetic records. Each route must stay at or below 1,500 ms p95 and 5,000 ms maximum. The timed workload has a 30-second deadline. | Excludes enrollment, four warm-ups, browser rendering and sustained load. Reported times vary by runner. |
| Software Supply Chain | Install the reporting lockfile, check npm advisories at high severity or above, compare linked Go module checksums to `go.sum` and check the standalone image metadata. | The inventory includes optional frontend build packages. The advisory check covers the reporting npm project. It is not a full Go or operating system vulnerability scan. |
| Accessibility | Keyboard checks and automated axe-core rules examine selected reporting views, including contrast and accessible names. Review incomplete rules in the job log, especially Finding Review contrast. | No claim of WCAG conformance. Test with assistive technology and users before acceptance. |
| Documentation and Links | Check local targets, heading anchors, translated clone commands, two Compose configurations, the account example and troubleshooting commands. Exercise the dashboard with adverse results. | External websites and complete translation accuracy require separate review. |
| Release Verification | After every preceding check passes, build the standalone Linux AMD64 reporting image, verify its labels and non-root user, save and reload it, check readiness and verify the SHA-256 manifest. | No full runtime, publishing, deployment, signing or registry push. |

Baseline Suites additionally shows the grouped PostgreSQL jobs, Web and Extension, and Fresh Reporting Installation. All three groups must pass. The PostgreSQL group combines three jobs. Open the individual job logs to investigate failures. The existing [server skip policy](reporting-verification.md#how-to-read-skips) applies to individual tests inside those jobs.

The dashboard always attempts to run after its dependencies complete. A skipped Release Verification after another failure is intentional. Correct the earliest failed job. The report is uploaded before the dashboard rejects an incomplete run. The overall GitHub run must also succeed, including artifact uploads.

## Verify the Downloads

The `reporting-inventory-<attempt>` artifact contains the standalone dependency inventory and checksums. The `verified-reporting-<attempt>` artifact contains the compressed reporting image, a fresh inventory from that build and its own checksums. Always use the inventory and manifest from the same artifact. Independent builds can have different image IDs. A checksum detects file changes. It does not prove who built the file.

Run this in each extracted directory on Linux.

```sh
sha256sum -c SHA256SUMS
```

In PowerShell, use the following from the extracted directory.

```powershell
Get-Content -LiteralPath .\SHA256SUMS | ForEach-Object {
    if ($_ -notmatch '^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$') { throw 'Invalid manifest entry' }
    $expected = $Matches[1]
    $name = $Matches[2]
    if ((Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash -ne $expected) {
        throw "Checksum mismatch for $name"
    }
}
```

After verification, use the reporting archive with the [prebuilt installation guide](../reporting/README.md#use-a-prebuilt-archive). The inventory’s `tag` field includes the first 12 commit characters and a unique build suffix. Match it with the tag reported by Docker after loading. The Actions archive contains the image. The Compose files and managed configuration instructions are in the matching checkout. The managed database image and your own secrets are separate.

## Reproduce a Failure

Use an isolated Linux development machine with dependencies listed in [Contributing](../CONTRIBUTING.md#reproduce-the-fork-checks). The [workflow file](../.github/workflows/artex-ci.yml) contains the exact job commands. Run the following from the checkout root for focused checks. Each installation run creates temporary services with its own local credentials.

```sh
python3 scripts/check-fork-guides.py
python3 .github/ci/check-install-docs.py
python3 -B .github/ci/test_dashboard.py
node --test testing/quality/explainability.test.mjs
node reporting/test-install.mjs --auth
node reporting/test-install.mjs --recovery
```

For the browser and accessibility jobs, use a disposable runner where installing browser dependencies is appropriate.

```sh
npm ci --ignore-scripts --prefix reporting
npm run build --prefix reporting
npm ci --ignore-scripts --prefix reporting/qa
node reporting/qa/node_modules/playwright-core/cli.js install --with-deps chromium firefox webkit
node reporting/qa/check.mjs browsers
node reporting/qa/check.mjs accessibility
```

Use the hosted Notification Isolation job for the namespace fixture. Local restricted containers may deny namespace creation. Do not change the host resolver, attach the application to a company network or grant the server container extra privileges to make that check pass.

## Troubleshooting

| Symptom | What to Check |
| --- | --- |
| No downloadable report | Sign in, match the run attempt and check that the dashboard upload finished. Expired artifacts require a new run. |
| Browser executable missing | Install the engines with the CLI from the matching QA lockfile. Verify the runner can reach the browser download service. |
| Namespace operation denied | Confirm the job uses a disposable Ubuntu VM. A restricted container can block private namespace creation. |
| High latency | Review each endpoint’s p95 and maximum, runner contention and PostgreSQL logs. A retry alone cannot explain a regression. |
| Advisory or audit registry error | Distinguish a registry outage from an advisory. Review the affected package and retest with the updated lockfile. |
| Release Verification skipped | Review the upstream job failures or cancellations. An incomplete run cannot produce a verified archive. |
| Checksum mismatch | Stop. Confirm the artifact and commit, then obtain a fresh copy. Do not mix manifests across attempts. |

See the [installation FAQ](reporting-faq.md) for enrollment, backup and reporting problems.
