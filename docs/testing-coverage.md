# Release Readiness Dashboard

[artex-install-status-begin]: #

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

This workflow produces two evidence ZIPs and a separate Linux x86-64 panel recovery ZIP. It does not publish Docker images, application installers or GitHub Releases. Integrated reporting remains part of Assurance Center. See [Installation Scope](../INSTALL.md#installation-scope).

[Open ARTEX 2.0 CI](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml) · [Coverage and Limitations](reporting-verification.md#coverage-and-limitations) · [Reproduce the Checks](../CONTRIBUTING.md#reproduce-the-fork-checks)

Start with the release checks for the exact commit you intend to use. A green workflow means the required automation completed successfully. Live integrations, human acceptance or dependency review can still be outstanding. The dashboard never authorizes deployment.

## Find a Report

1. Open the workflow and select the right commit and attempt. Pull requests can test a merge commit. For a fresh set of artifacts rerun all jobs together.
2. Open Release Readiness Dashboard in the job summary. Sign in to GitHub to download `testing-coverage-<attempt>`, then [verify the ZIP](#verify-the-downloads) before opening `index.html` offline.
3. Select a number to jump to a release check. Use Needs Review to see incomplete evidence and failed checks. Untested lists boundaries outside the workflow. Search Checks filters the current view. Print Report includes all rows.
4. Compare Run reads a previous schema 2 `coverage.json` from the same repository on your device. It shows current minus previous values for matching metrics. Compare the same workload duration, environment and data size. Percentage point changes are marked pp. No report is uploaded.
5. Keep the matching artifacts with the run link. CI requests 30 days of retention. An early cancellation can leave no report. A dashboard generated before the browser or upload step fails does not override the final workflow conclusion.

### Database Patch Evidence

Expand Database Patch Evidence below the summary to see the BusyBox version and build count. The panel links to Package Maintenance for this commit and Run Artifacts for the matching attempt. Missing or malformed versions and fewer than three builds prevent a passing audit. The [maintenance guide](package-maintenance.md) explains how to verify all three package names and check a running instance. Actions artifacts do not create Releases or Packages.

## Read the Results

The report shows 13 release checks, nine quality checks and three baseline groups. Results overlap. Administrator Lifecycle uses Authentication Security and Backup Integrity uses Database Recovery. Statement coverage applies to each of the three Go package suites separately. It excludes the Linux permission rerun and the web application.

| Status | Interpretation |
| --- | --- |
| Passed | Evidence for the stated scope completed successfully. |
| Partial | The automated portion passed. The optional live probe did not run. |
| Manual Review | Touch emulation and automated accessibility passed. A completed physical review is still needed. |
| Review Required | A security advisory needs triage or other acceptance evidence is pending. |
| Failed, Cancelled, Missing or Skipped | Required evidence failed to complete or was invalid. Inspect the earliest affected job. |
| Untested | Outside the automated environment. Document separate acceptance or keep the item open. |

Open CLI and Docker Checks or inspect `installationChecks` in `coverage.json` for Host File Permissions and Git and Docker Privacy. Missing or failed results block verification. Both use temporary files. The two full installation rows under Outside This Run describe coverage limits. The Docker option is withdrawn. See [Privacy Checks](../INSTALL.md#privacy-checks).

## Release Checks

| # | Check | Evidence and Limits |
| --- | --- | --- |
| 1 | Integrated UI and API | Chromium uses a real HTTPS proxy, managed reporting API and PostgreSQL. Enrollment, six workspace views, account changes, saved drafts and sign-out are exercised. |
| 2 | Reporting Schema Upgrade | Fresh setup plus an existing two-migration fixture upgraded to local accounts. This exercises the supported transition, not every historical version. |
| 3 | Administrator Lifecycle | Setup renewal, first-use credentials, password rotation, session invalidation, reactivation and second-administrator recovery. |
| 4 | Role-Based Access Control | Enforce unauthorized and forbidden operations against the managed reporting API. |
| 5 | Database Migration and Rollback | Induce an incomplete schema transition, check transaction rollback and retry. No binary downgrade. |
| 6 | Backup Integrity and Recovery | Reject a truncated dump. Restore a valid one to empty storage and compare records, accounts, exports and history without carrying over sessions. |
| 7 | Dependency Vulnerability Audit | Scan tracked Go, npm and Python manifests and three PostgreSQL builds. Verify the BusyBox family, normal startup, existing Alpine data and restart. Verify the PostgreSQL version and isolated Python parser. Upload `advisories.json` before blocking critical and high matches. See [Dependency Remediation](dependency-remediation.md). |

| 8 | Live AI Explainability | Run offline grading tests on synthetic examples. An approved live model must return correctly attributed, supported answers to complete this check. |
| 9 | AI Privacy and Data Leakage | Check the reporting projection and outbound synthetic payloads for private markers. This cannot establish a provider's retention policy. |
| 10 | External Notification Delivery | Test the Go webhook adapter and synthetic receiver contract locally. Require a matching live test receipt for a complete result. |
| 11 | Sustained Load and Reliability | Four authenticated readers for 60 seconds or 300 seconds in scheduled runs. Require zero errors, unchanged data, sufficient throughput, p95 at most 1.5 seconds and maximum at most 5 seconds. |
| 12 | TLS and Reverse Proxy | Check certificate trust, hostname, forwarded request handling, origin, session cookie and logout against a local TLS proxy. |
| 13 | Accessibility and Real Devices | Automated keyboard, axe, forced colors and touch checks plus a commit-specific manual checklist. |

See the [integration guide](../testing/release/integrations/README.md) and [reliability guide](../testing/release/reliability/README.md) for the stimuli, thresholds and provider contracts.

## When Checks Run

Pushes and pull requests to `main`, `v*` tags and manual runs start the isolated checks. The nightly schedule requests 02:37 UTC. Forks may require the owner to enable scheduled workflows. Use the run history to confirm execution. Schedules and manual evaluations use synthetic data. No production credentials or company directory are required.

The AI and notification probes are disabled by default. Configure dedicated test environments and approval rules as described in [Release Integration Checks](../testing/release/integrations/README.md). Request the desired probe on a manual main run, or enable its nightly variable. A requested probe without its test credentials fails. Pull requests receive neither probe. Never paste credentials, real evidence or customer addresses into inputs or review issues.

## Physical Device Review

Use a maintainer-authored issue in this repository. Include only non-sensitive observations. Replace the placeholders, run each task on the intended release commit and mark it complete only after it passes. Record the actual hardware, browser, operating system and assistive technology. Check focus order, validation announcements, zoom to 200%, phone navigation, the Technical Appendix and printed output.

```text
Revision FULL_40_CHARACTER_COMMIT_SHA
Device | Hardware and operating system
Browser | Name and version
Screen Reader | Name and version
Observations | Results and any limits
- [ ] Keyboard and Focus
- [ ] Screen Reader and Alerts
- [ ] Zoom and Reflow
- [ ] Physical Phone and Touch
- [ ] Report Review and Printing
```

Change each completed box to `[x]`. Close the issue as completed. Choose Run Workflow on `main` and enter its number in the device review field. The job checks the exact revision, author association, recorded details, completion state and checklist. This validates the recorded human review. It cannot independently witness the device session or certify WCAG conformance. Run the live checks in the same attempt if their evidence is needed together.

## Maintenance Checks

The required PostgreSQL jobs include service-qualified scope rejection, historical exclusion comparisons, upgrade and reopen, destination changes, and separate managed request, response and database confirmation events. Web and Extension checks Audit History on narrow and wide screens. See [Authorisation and Audit Review](authorization-audit-review.md) for limits on historical and live evidence.

The [evidence and governance checks](reporting-verification.md#evidence-and-governance-checks) run in the existing jobs. PostgreSQL / db exercises deletion rollback, schema compatibility, scope and activity boundaries. PostgreSQL / server checks panel access, paused deadlines and malformed policy data. PostgreSQL / assurance distinguishes requested and denied writes and checks archive metadata. Documentation and Links exercises the rotation shell helper. Web and Extension checks the pilot UI at desktop and mobile widths. No live provider billing or automatic retention is involved.

Use the [32 acceptance checks](fork-differences.md#maintenance-and-privacy-updates) to identify the relevant result. The workflow groups these checks into existing jobs.

| Job | Evidence to Look For |
| --- | --- |
| PostgreSQL / server | Session selection, simultaneous file creation, checkpoint completion, preserved warnings, paused time, diagnostics and update checks. |
| PostgreSQL / db | Stable paging, concurrent revocation, history index validation, default service ports and workspace separation. |
| PostgreSQL / assurance | Separate test processes for model timing and prompt estimates, privacy, archive chronology, service errors, archive cancellation and panel key rotation. The rotation fixture calls the real maintenance handler without starting the panel. Each must report the required test names. The summary shows separate counts. The cancellation suite repeats the same test five times. |
| Web and Extension | Browser account controls, keyboard labels, file creation, text statuses, translations and the production export. |
| Documentation and Links | Installation status in six languages, link checks and fixtures for backup publication, release notes and shutdown timing. |

The fixtures use synthetic records. A proxy configuration, native macOS permissions, live Kubernetes credentials and actual email delivery need separate acceptance in the intended environment. Automated keyboard checks do not replace a screen-reader review.

## What Remains Untested

| Area | Why It Remains Open |
| --- | --- |
| Full CLI Installation | No clean host run verifies all requirements, startup, persistence, upgrade, rollback and removal. POSIX metadata fixtures do not assess effective access on a real host. |
| Full Docker Installation | The reporting-only Docker option was withdrawn. Temporary tests of database and reporting components do not exercise or distribute a full application package. |
| Live Environments and OT | The panel and managed reporting have separate tests. CI has no bundled offensive execution environment, live targets or physical OT devices. Synthetic records exercise reporting only. |
| Live Sandbox Restore | The isolated server has no live workers or Docker socket. The PostgreSQL archive contains reporting data only. |
| Live Model and Delivery | Without approved test credentials only deterministic fixtures run. A passing single-model or single-receiver probe cannot certify other models, customer data handling, production mail or chat delivery. |
| Production Operations | A disposable TLS proxy and short synthetic workload cannot establish production certificates, DNS, long-duration capacity, failover, recovery objectives, binary downgrade or customer backup restoration. |
| Human Accessibility | Emulators and automated rules cannot establish screen-reader usability or hardware behavior. Review the specific OS and devices separately. |
| Dependency Boundaries | Alpine advisories omit unfixed issues. Source-built PostgreSQL receives a version check. Other runtime images, untracked binaries and build environments remain outside this OS scan. Advisory counts include repeated package occurrences and do not establish exploitability. |

## Quality Checks

The account and database jobs exercise [protected recovery](local-accounts.md#panel-password-recovery), evidence signatures, initial approval validation and stable attribution. Web checks cover request headers and view state. Notification checks cover redirects and custom URL handling. Review the [upstream change map](fork-differences.md#ten-upstream-safeguards). These are additional checks within existing jobs. They do not certify a production upgrade or live delivery.

| Check | Evidence Required for a Pass | Boundary |
| --- | --- | --- |
| Notification Isolation | Local DNS, HTTP and SMTP fixtures must allow explicit destinations, refuse protected destinations and reject an unsafe redirect. Both SMTP subtests must run. | Network and resolver files exist only in disposable Linux namespaces. No external delivery. |
| AI Explainability Regression | Six synthetic cases check simulated observations, uncertainty, attributed human decisions, OT impact, private citations and comparable public retests. | Deterministic review behavior. No live provider or model quality score. |
| Database Recovery | An actual PostgreSQL 16 dump is restored to a second empty project. Accounts, private records, approved JSON and history must survive. Session rows are excluded. | Includes [Debian to Alpine recovery](reporting-database-migration.md) and refusal of the old volume. No production data, custom extensions or site recovery objective. |
| Browser Compatibility | Chromium, Firefox and WebKit exercise the reporting test bundle, sign-in and workspace navigation with synthetic responses. | Engine tests on Linux. No physical mobile device or production proxy. |
| Authentication Security | Verify setup and session expiry, password changes, forced resets, administrator controls, invalidation and cookie behavior. | Disposable reporting accounts. Tests move expiry timestamps in test storage and simulate HTTPS headers. |
| Performance Testing | Four signed-in clients make 80 timed TLS reads of 64 synthetic records. Each route must stay at or below 1,500 ms p95 and 5,000 ms maximum. The timed workload has a 30-second deadline. | Excludes enrollment, four warm-ups, browser rendering and sustained load. Reported times vary by runner. |
| Software Supply Chain | Check the reporting lockfile, npm advisories, Go module checksums and temporary fixture metadata. | The test image is removed after inspection. No image or inventory is published. |
| Accessibility | Keyboard checks and automated axe-core rules examine selected reporting views, including contrast and accessible names. The test scrolls initially inconclusive evidence labels into view and checks their contrast again. A violation fails the job. Review unresolved items in the job log. | No claim of WCAG conformance. Test with assistive technology and users before acceptance. |
| Documentation and Links | Check links, translations, withdrawal notices, privacy examples and the two evidence formats. Exercise file permissions, Git and Docker exclusions on synthetic data. | External sites and complete translation accuracy require separate review. |

Baseline Suites includes the three PostgreSQL jobs, Web and Extension, Portable Panel Recovery and Reporting Test Fixture. See [How to Read Skips](reporting-verification.md#how-to-read-skips) for individual tests inside a passing job. A required skip or missing metric prevents a successful dashboard verification.

Web and Extension opens Package Maintenance in an authenticated panel, tests search and the empty state, then compares every displayed command block with the [guide](package-maintenance.md) from the same commit. It checks that each block has a Copy Commands button. This check never runs the examples. The page explanation describes local search and how to verify the version in a running container.

## Verify the Downloads

GitHub Actions stores evidence for the run and attempt that produced it. Only the recovery kit includes an executable. Obtain it from a reviewed, successful main push. Never use a pull request build for recovery.

| Artifact | Contents |
| --- | --- |
| `panel-recovery-linux-amd64-<attempt>` | Linux x86-64 helper, two Bash scripts, recovery metadata and SHA256SUMS. Follow [Recovery on a Host Without Go](local-accounts.md#recovery-on-a-host-without-go). |
| `testing-coverage-<attempt>` | Offline `index.html`, `coverage.json`, `coverage.md` and `SHA256SUMS`. |
| `dependency-audit-<attempt>` | `advisories.json` with manifest counts, PostgreSQL versions, Alpine packages and scanner results, plus `SHA256SUMS`. |

Check the commit, run attempt and job result for each file. A targeted rerun can retain the audit from an earlier successful job. Use the most recent completed dashboard for the same commit. Historical reporting artifacts may remain on older runs until they expire. They are outside the current distribution.

From a trusted checkout, use Python 3.10 or later. Replace `PATH_TO_ZIP` with the downloaded path, `REVIEWED_COMMIT` with the full 40-character commit and `ZIP_DIGEST` with the matching SHA-256 from GitHub. Never compute the expected digest from the ZIP itself.

```sh
python3 -B scripts/verify_ci_download.py "PATH_TO_ZIP" --revision REVIEWED_COMMIT --sha256 ZIP_DIGEST --kind dependency-audit
```

Accepted values for `--kind` are `dependency-audit`, `testing-coverage` and `panel-recovery-linux-amd64`. On Windows, replace `python3` with `py -3`. The tool verifies the ZIP, file list, internal checksums and JSON revision before extraction. The helper is limited to 4 MiB, each other file to 2 MiB and the ZIP and total uncompressed payload to 8 MiB. Exit 0 means these checks passed, 1 signals failed verification and 2 indicates invalid arguments. Stop on failure. The check establishes file integrity for the supplied digest.

The recovery, audit and dashboard jobs each download their own ZIP by artifact ID and compare it to the [upload digest](https://github.com/actions/upload-artifact#outputs). Always check the final job result. A dashboard cannot include the outcome of its own upload. See [Package Maintenance](package-maintenance.md#verify-downloads) for additional checks.

## Reproduce a Failure

Use an isolated Linux development machine with dependencies listed in [Contributing](../CONTRIBUTING.md#reproduce-the-fork-checks). The [workflow file](../.github/workflows/artex-ci.yml) contains the exact job commands. Run the following from the checkout root for focused checks. Each integration test creates temporary services with its own local credentials.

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

For additional focused checks on a disposable machine, use the following from the checkout root after installing the browser dependencies above.

```sh
python3 -B -m unittest discover -s .github/ci -p 'test_*.py'
node reporting/qa/check.mjs devices
node reporting/test-install.mjs --integrated
node reporting/test-install.mjs --upgrade
node reporting/test-install.mjs --rbac
node reporting/test-install.mjs --migration
node reporting/test-install.mjs --load
node reporting/test-install.mjs --tls

```

The reporting tests use disposable images, credentials and database volumes. They run without live provider requests. Keep them isolated from deployed services and existing data.

## Troubleshooting

| Symptom | What to Check |
| --- | --- |
| No downloadable report | Sign in, match the run attempt and check that the dashboard upload finished. Expired artifacts require a new run. |
| Browser Compatibility has not reached the tests | Install Browser System Dependencies downloads Ubuntu packages. Install Chromium, Firefox and WebKit downloads the browser engines. Check the last completed step and the mirror or download error. The reporting tests start in the third step. |
| Browser executable missing | Install the engines with the CLI from the matching QA lockfile. Verify the runner can reach the browser download service. |
| Namespace operation denied | Confirm the job uses a disposable Ubuntu VM. A restricted container can block private namespace creation. |
| High latency | Review each endpoint’s p95 and maximum, runner contention and PostgreSQL logs. A retry alone cannot explain a regression. |
| Advisory or audit registry error | Distinguish a registry outage from an advisory. Review the affected package and retest with the updated lockfile. |
| Checksum mismatch | Stop. Confirm the artifact and commit, then obtain a fresh copy. Do not mix manifests across attempts. |
| Review Required after a green run | Inspect lower-severity findings, opt-in jobs and physical review. See the [remaining limits](dependency-remediation.md#release-gate-and-remaining-limits). |
| Missing scanner package list | Check the lockfile format, database download and scanner output. Missing inputs are never treated as clean. |
| PostgreSQL Suites shows Missing after the tests pass | Check for a numeric statement percentage from each package. The parser reads logs as bytes because fixtures can contain binary data. Do not publish raw fixture logs. |
| Live job failed or blocked | Review the protected environment, test endpoint contract and approval. Never print secrets in diagnostics. |
| Compare Run rejects a file | Use a schema 2 coverage JSON file from this repository. The earlier testing dashboard used schema 1. |

See the [installation FAQ](reporting-faq.md) for enrollment, backup and reporting problems.
