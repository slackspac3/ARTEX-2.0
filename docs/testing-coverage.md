# Release Readiness Dashboard

[artex-install-status-begin]: #

`verified-reporting-<attempt>` · The Docker archive covers standalone reporting only. Full ARTEX 2.0 installation remains unverified. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

The release checks cover reporting, selected web and server tests, and database builds. See [Installation Scope](../INSTALL.md#installation-scope).

[Open ARTEX 2.0 CI](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml) · [Coverage and Limitations](reporting-verification.md#coverage-and-limitations) · [Reproduce the Checks](../CONTRIBUTING.md#reproduce-the-fork-checks)

Start with the release checks for the exact commit you intend to use. A green workflow means the required automation completed successfully. Live integrations, human acceptance or dependency review can still be outstanding. The dashboard never authorizes deployment.

## Find a Report

1. Open the workflow and select the right commit and attempt. Pull requests can test a merge commit. For a fresh set of artifacts rerun all jobs together.
2. Read Release Readiness Dashboard in the job summary. Sign in to GitHub and download `testing-coverage-<attempt>`. The existing artifact prefix and filenames are retained for compatibility. Verify the manifest before opening `index.html` offline.
3. Select a number to jump to a release check. Use Needs Review to see incomplete evidence and failed checks. Untested lists boundaries outside the workflow. Search Checks filters the current view. Print Report includes all rows.
4. Compare Run reads a previous schema 2 `coverage.json` from the same repository on your device. It shows current minus previous values for matching metrics. Compare the same workload duration, environment and data size. Percentage point changes are marked pp. No report is uploaded.
5. Keep the matching artifacts with the run link. CI requests 30 days of retention. An early cancellation can leave no report. A dashboard generated before the browser or upload step fails does not override the final workflow conclusion.

### Database Patch Evidence

Expand Database Patch Evidence below the summary to see the BusyBox version and build count. The panel links to Package Maintenance for this commit and Run Artifacts for the matching attempt. Missing or malformed versions and fewer than three builds prevent a passing audit. The [maintenance guide](package-maintenance.md) explains how to verify all three package names and check a running instance. Actions artifacts do not create Releases or Packages.

## Read the Results

The report shows 15 release decisions, ten quality checks and three baseline groups. Some results are shared. Administrator Lifecycle uses Authentication Security, Backup Integrity uses Database Recovery, and the SBOM comes from Release Verification. Counts cannot be added. The PostgreSQL group reports top-level passes, skips and measured statement coverage for each Go package under test. The individual Linux permission rerun, web application and remaining code are outside those percentages.

| Status | Interpretation |
| --- | --- |
| Passed | Evidence for the stated scope completed successfully. |
| Partial | An automated portion passed. The live probe or signing step was outside the run. |
| Manual Review | Touch emulation and automated accessibility passed. A completed physical review is still needed. |
| Review Required | A security advisory needs triage or other acceptance evidence is pending. |
| Failed, Cancelled, Missing or Skipped | Required evidence failed to complete or was invalid. Inspect the earliest affected job. |
| Untested | Outside the automated environment. Document separate acceptance or keep the item open. |

Open CLI and Docker Checks in the HTML dashboard or read `installationChecks` in `coverage.json`. Host File Permissions, Git and Docker Privacy and Reporting ZIP Integrity are separate step results. Missing or failed evidence prevents the relevant job from counting as passed. Full CLI Installation and Full Docker Installation remain under Outside This Run even when all three steps pass. See [Privacy Checks](../INSTALL.md#privacy-checks) for safe local checks.

## Release Checks

| # | Check | Evidence and Limits |
| --- | --- | --- |
| 1 | Integrated UI and API | Chromium uses a real HTTPS proxy, managed reporting API and PostgreSQL. Enrollment, six workspace views, account changes, saved drafts and sign-out are exercised. |
| 2 | Fresh Installation and Upgrade | Fresh setup plus an existing two-migration fixture upgraded to local accounts. This exercises the supported transition, not every historical version. |
| 3 | Administrator Lifecycle | Setup renewal, first-use credentials, password rotation, session invalidation, reactivation and second-administrator recovery. |
| 4 | Role-Based Access Control | Enforce unauthorized and forbidden operations against the managed reporting API. |
| 5 | Database Migration and Rollback | Induce an incomplete schema transition, check transaction rollback and retry. No binary downgrade. |
| 6 | Backup Integrity and Recovery | Reject a truncated dump. Restore a valid one to empty storage and compare records, accounts, exports and history without carrying over sessions. |
| 7 | Dependency Vulnerability Audit | Scan tracked Go, npm and Python manifests and three PostgreSQL builds. Verify the BusyBox family, normal startup, existing Alpine data and restart. Verify the PostgreSQL version and isolated Python parser. Upload `advisories.json` before blocking critical and high matches. See [Dependency Remediation](dependency-remediation.md). |
| 8 | SBOM and Build Provenance | Link the reporting archive, inventory, CycloneDX 1.6 SBOM and build record by SHA-256. A separate job signs the manifest on main and version tags. |
| 9 | Live AI Explainability | Run offline grading tests on synthetic examples. An approved live model must return correctly attributed, supported answers to complete this check. |
| 10 | AI Privacy and Data Leakage | Check the reporting projection and outbound synthetic payloads for private markers. This cannot establish a provider's retention policy. |
| 11 | External Notification Delivery | Test the Go webhook adapter and synthetic receiver contract locally. Require a matching live test receipt for a complete result. |
| 12 | Sustained Load and Reliability | Four authenticated readers for 60 seconds or 300 seconds in scheduled runs. Require zero errors, unchanged data, sufficient throughput, p95 at most 1.5 seconds and maximum at most 5 seconds. |
| 13 | TLS and Reverse Proxy | Check certificate trust, hostname, forwarded request handling, origin, session cookie and logout against a local TLS proxy. |
| 14 | Accessibility and Real Devices | Automated keyboard, axe, forced colors and touch checks plus a commit-specific manual checklist. |
| 15 | Installation Guide Reproduction | Validate and run the allowlisted Quick Preview Compose steps, check the service and ten packaged guides, then tear down the project. |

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

## What Remains Untested

| Area | Why It Remains Open |
| --- | --- |
| Full CLI Installation | No clean host run verifies all requirements, startup, persistence, upgrade, rollback and removal. POSIX metadata fixtures do not assess effective access on a real host. |
| Full Docker Installation | CI builds and restores standalone reporting and checks PostgreSQL separately. It has no end-to-end evidence for a single distribution containing the complete application and dependencies. |
| Live Environments and OT | The panel and managed reporting have separate tests. CI has no bundled offensive execution environment, live targets or physical OT devices. Synthetic records exercise reporting only. |
| Live Sandbox Restore | The isolated server has no live workers or Docker socket. The PostgreSQL archive contains reporting data only. |
| Live Model and Delivery | Without approved test credentials only deterministic fixtures run. A passing single-model or single-receiver probe cannot certify other models, customer data handling, production mail or chat delivery. |
| Production Operations | A disposable TLS proxy and short synthetic workload cannot establish production certificates, DNS, long-duration capacity, failover, recovery objectives, binary downgrade or customer backup restoration. |
| Human Accessibility | Emulators and automated rules cannot establish screen-reader usability or hardware behavior. Review the specific OS and devices separately. |
| Dependency Boundaries | Alpine advisories omit unfixed issues. Source-built PostgreSQL receives a version check. Other runtime images, untracked binaries and build environments remain outside this OS scan. Advisory counts include repeated package occurrences and do not establish exploitability. |

## Quality Checks

| Check | Evidence Required for a Pass | Boundary |
| --- | --- | --- |
| Notification Isolation | Local DNS, HTTP and SMTP fixtures must allow explicit destinations, refuse protected destinations and reject an unsafe redirect. Both SMTP subtests must run. | Network and resolver files exist only in disposable Linux namespaces. No external delivery. |
| AI Explainability Regression | Six synthetic cases check simulated observations, uncertainty, attributed human decisions, OT impact, private citations and comparable public retests. | Deterministic review behavior. No live provider or model quality score. |
| Database Recovery | An actual PostgreSQL 16 dump is restored to a second empty project. Accounts, private records, approved JSON and history must survive. Session rows are excluded. | Includes [Debian to Alpine recovery](reporting-database-migration.md) and refusal of the old volume. No production data, custom extensions or site recovery objective. |
| Browser Compatibility | Chromium, Firefox and WebKit exercise the production reporting bundle, sign-in and workspace navigation with synthetic responses. | Engine tests on Linux. No physical mobile device or production proxy. |
| Authentication Security | Verify setup and session expiry, password changes, forced resets, administrator controls, invalidation and cookie behavior. | Disposable reporting accounts. Tests move expiry timestamps in test storage and simulate HTTPS headers. |
| Performance Testing | Four signed-in clients make 80 timed TLS reads of 64 synthetic records. Each route must stay at or below 1,500 ms p95 and 5,000 ms maximum. The timed workload has a 30-second deadline. | Excludes enrollment, four warm-ups, browser rendering and sustained load. Reported times vary by runner. |
| Software Supply Chain | Install the reporting lockfile, check npm advisories at high severity or above, compare linked Go module checksums to `go.sum` and check the standalone image metadata. | The inventory includes optional frontend build packages. The advisory check covers the reporting npm project. It is not a full Go or operating system vulnerability scan. |
| Accessibility | Keyboard checks and automated axe-core rules examine selected reporting views, including contrast and accessible names. The test scrolls initially inconclusive evidence labels into view and checks their contrast again. A violation fails the job. Review unresolved items in the job log. | No claim of WCAG conformance. Test with assistive technology and users before acceptance. |
| Documentation and Links | Check local targets, heading anchors, translated clone commands, two Compose configurations, the account example and troubleshooting commands. Exercise the dashboard with adverse results, POSIX file modes, Git and three Docker contexts using disposable fixtures. | External websites and complete translation accuracy require separate review. |
| Release Verification | After every preceding check passes, build the standalone Linux AMD64 reporting image, verify its labels and non-root user, save and reload it, check readiness and verify the uploaded ZIP and SHA-256 manifest. | Archive creation is separate from manifest signing. No combined runtime, registry push or deployment. |

Baseline Suites includes the three PostgreSQL jobs, Web and Extension, and Fresh Reporting Installation. See [How to Read Skips](reporting-verification.md#how-to-read-skips) for individual tests inside a passing job. A required skip or missing metric prevents a successful dashboard verification.

Web and Extension opens Package Maintenance in an authenticated panel, tests search and the empty state, then compares every displayed command block with the [guide](package-maintenance.md) from the same commit. It checks that each block has a Copy Commands button. This check never runs the examples. The page explanation describes local search and how to verify the version in a running container.

## Verify the Downloads

| Artifact | Contents |
| --- | --- |
| `testing-coverage-<attempt>` | Offline `index.html`, `coverage.json`, `coverage.md` and `SHA256SUMS`. |
| `reporting-inventory-<attempt>` | Independent build inventory and manifest. A different image ID or tag is possible. |
| `dependency-audit-<attempt>` | Advisory occurrences, source manifests, PostgreSQL binary version, base digest, local image ID, APK inventory and scanner metadata with checksums. |
| `verified-reporting-<attempt>` | Compressed Linux AMD64 reporting archive, `reporting-dependencies.json`, `reporting.cdx.json`, `build-record.json` and `SHA256SUMS`. |

Before extraction, use Python 3.10 or later from a trusted checkout. Replace `PATH_TO_ZIP` with the download path, `REVIEWED_COMMIT` with the full 40-character commit SHA and `ZIP_DIGEST` with the SHA-256 digest of that ZIP from the matching Actions run and attempt. Do not take the expected digest from the file you are checking. On Windows use `py -3` in place of `python3`.

```sh
python3 -B scripts/verify_ci_download.py "PATH_TO_ZIP" --revision REVIEWED_COMMIT --sha256 ZIP_DIGEST --kind verified-reporting
```

Set `--kind` to `verified-reporting`, `testing-coverage`, `reporting-inventory` or `dependency-audit`. Omit the attempt suffix. The tool reads the ZIP offline and checks the digest, file list, internal checksums and revision without extracting or running files. Exit 0 passes integrity checks, 1 signals a verification failure and 2 indicates invalid arguments. Stop on any failure. Verify the signed reporting manifest separately.

The four upload jobs download their own artifact by ID and verify the ZIP against the upload step's digest and the current commit. Check Verify Downloaded Actions ZIP Against This Commit in Software Supply Chain, Dependency and OS Audit, Release Verification and Release Readiness Dashboard. The dashboard cannot report its own final upload verification. Check the job conclusion too.

Only the expected flat files are accepted. The ZIP and uncompressed contents are each limited to 64 MiB, with a 2 MiB limit per non-image file. Reporting verification compares the archive digest, executable hash, image identity and CycloneDX component across the metadata. These comparisons do not run or authenticate an image. See the [artifact outputs](https://github.com/actions/upload-artifact#outputs) and [download API](https://docs.github.com/en/rest/actions/artifacts#download-an-artifact).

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

For a signed main or version-tag run, use [GitHub CLI attestation verification](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) in the extracted reporting directory.

```sh
gh attestation verify SHA256SUMS --repo slackspac3/ARTEX-2.0 --signer-workflow slackspac3/ARTEX-2.0/.github/workflows/artex-ci.yml
```

Match the reported revision, build record and artifact to the source commit, then verify every manifest digest. The standalone reporting SBOM includes linked modules and frontend lock entries, including optional build tools. It does not cover the separate PostgreSQL images. A critical or high match fails Dependency and OS Audit after evidence upload. Lower severities still require triage. An approval for the reviewed revision is a separate decision.

Use the [prebuilt installation guide](../reporting/README.md#use-a-prebuilt-archive) after verifying the archive. Use the image tag in the same archive's inventory. Compose files, database and secrets are separate.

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
python3 .github/ci/reproduce.py
```

The last command uses a temporary Docker tag and project. Use a disposable Docker environment with no existing installation. Live requests are never needed to run this list.

## Troubleshooting

| Symptom | What to Check |
| --- | --- |
| No downloadable report | Sign in, match the run attempt and check that the dashboard upload finished. Expired artifacts require a new run. |
| Browser Compatibility has not reached the tests | Install Browser System Dependencies downloads Ubuntu packages. Install Chromium, Firefox and WebKit downloads the browser engines. Check the last completed step and the mirror or download error. The reporting tests start in the third step. |
| Browser executable missing | Install the engines with the CLI from the matching QA lockfile. Verify the runner can reach the browser download service. |
| Namespace operation denied | Confirm the job uses a disposable Ubuntu VM. A restricted container can block private namespace creation. |
| High latency | Review each endpoint’s p95 and maximum, runner contention and PostgreSQL logs. A retry alone cannot explain a regression. |
| Advisory or audit registry error | Distinguish a registry outage from an advisory. Review the affected package and retest with the updated lockfile. |
| Release Verification skipped | Review the upstream job failures or cancellations. An incomplete run cannot produce a verified archive. |
| Checksum mismatch | Stop. Confirm the artifact and commit, then obtain a fresh copy. Do not mix manifests across attempts. |
| Review Required after a green run | Inspect lower-severity findings, opt-in jobs and physical review. See the [remaining limits](dependency-remediation.md#release-gate-and-remaining-limits). |
| Missing scanner package list | Check the lockfile format, database download and scanner output. Missing inputs are never treated as clean. |
| PostgreSQL Suites shows Missing after the tests pass | Check for a numeric statement percentage from each package. The parser reads logs as bytes because fixtures can contain binary data. Do not publish raw fixture logs. |
| Live job failed or blocked | Review the protected environment, test endpoint contract and approval. Never print secrets in diagnostics. |
| Compare Run rejects a file | Use a schema 2 coverage JSON file from this repository. The earlier testing dashboard used schema 1. |

See the [installation FAQ](reporting-faq.md) for enrollment, backup and reporting problems.
