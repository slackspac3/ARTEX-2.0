# Reporting Verification Guide

## Availability and History Checks

| Test Area | What Must Pass |
| --- | --- |
| Probe Separation | With storage unavailable, anonymous GET and HEAD liveness stay healthy. Readiness fails and protected requests stay gated. |
| Sign-In and Draft Recovery | Verify progressive delays, administrator recovery and a matched account. Confirm no cleartext web storage, no automatic replay after 401, no cross-account recovery and expiry of the recovery window. |
| Report Approval | Save international text, reject unsafe controls with a field-level error, approve and reopen. Verify the digest and read-only archive, contributor restrictions, shared administration, migration and retention. |
| Portable Panel Recovery | Test the kit without Go on the recovery host. Reject changed files, preserve unrelated sessions and roll back an interrupted reset. Verify the Actions ZIP and matching revision. |
| Automatic Defensive Checks | Six isolated approval denial cases and four rate-limit or cancellation cases run in the assurance job. Missing required names or unexpected skips fail the job. Other inherited suites remain manual. |

The managed editor sends `X-ARTEX-Account-ID` as an account precondition. The session remains authoritative. A mismatch returns 401. GET `/api/assurance/engagements/{id}/approvals` lists up to 51 retained entries, newest first. Use the last displayed revision as the exclusive `before` cursor after displaying 50. Append `/{revision}` for the read-only Publisher view. Approval retention and role restrictions apply to both routes. See [Remaining Evidence](upstream-maintenance.md#outstanding-verification).

[artex-install-status-begin]: #

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

See [Privacy Checks](../INSTALL.md#privacy-checks) and [Outstanding Verification](../INSTALL.md#outstanding-verification). The [CI downloads](testing-coverage.md#verify-the-downloads) contain two evidence archives and a separate Linux x86-64 panel recovery kit.

Reporting remains available in the integrated workspace. The standalone Docker option has been withdrawn. CI uses test-only resources to verify account controls, records and exports. Protect [existing standalone data](../reporting/README.md#existing-standalone-data) separately.

[Integrated Reporting](../reporting/README.md) · [Workspace Guide](red-team-workspaces.md) · [FAQ](reporting-faq.md)

Use synthetic data to verify ARTEX 2.0 reporting. Start with a disposable database and separate local test accounts. Monitor both the browser and the service. A readiness probe cannot verify sign-in, complete a report or check a document’s layout.

## Evidence and Governance Checks

| Check | Expected Result |
| --- | --- |
| Remove a synthetic finding with sole proof, then repeat with independent proof. | The first panel goal reopens. The second stays met. A failed goal update preserves the original finding and evidence link. |
| Review an older archive and one containing a recorded drop marker. | Missing counts are Unknown. A marker counts as a stream with drops, separately from omitted messages. |
| Test panel key maintenance on matching and mismatched disposable schemas. | The compatibility check leaves the data and keys unchanged. Pending, changed or missing history prevents rotation. |
| Cancel a synthetic multipart upload and pause a deadline. | Cleanup gets a fresh context. Failures are visible. A paused task is not settled by its former deadline. |
| Compare [AI Governance](ai-governance.md) with synthetic source totals. | Bound totals exclude other workspaces. Running sessions stay out of the age review. Changing rates causes no provider or database write. |
| Submit a qualified host value, an unsupported service field and a combined approval in a batch. | No widened permission or partial combined decision. Goals and replacement URLs do not grant access. |
| Submit an actor field in a single and a batch decision. Then submit a valid decision. | Both invalid requests return HTTP 400 without changing the pending record. Only the valid decision records the session identity and trusted peer. |
| Reopen an upgraded store with active historical exclusions. | Original exact, suffix, fuzzy and internationalised cases retain their meaning or the policy stays on hold. No pattern appears in the diagnostic. |
| Compare an HTTP 403, HTTP 202, an interrupted response and a confirmed transaction. | Inspect separate request, response and commit rows by ID. A refusal and an acceptance differ. A failed initial receipt prevents dispatch. Missing final evidence stays unresolved. See [audit limits](authorization-audit-review.md). |

Synthetic data cannot establish customer retention requirements, actual spend, production recovery, full archive fidelity or network policy parity. A [service approval](authorization-audit-review.md#findings-and-controls) needs independent verification.

## Automated Checks

The [maintenance checks](testing-coverage.md#maintenance-checks) cover device sign-out, model timing boundaries, file conflicts, archive ordering and private diagnostics. For manual review, sign out one synthetic panel session on a later page, confirm other sessions remain usable and verify that reporting access is unchanged. Check an empty timing sample and a measured zero separately.

The [ten safeguards](fork-differences.md#ten-upstream-safeguards) have separate acceptance criteria. Recovery runs against a disposable PostgreSQL instance with synthetic users. An intentionally failed revocation must cancel the password write. Signed evidence tests include a changed archive and wrong key. Delivery checks use synthetic endpoints. No customer data or production credentials are needed.

[ARTEX 2.0 CI](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml) runs on pushes and pull requests to `main`, tags matching `v*` and manual runs. A nightly run requests five minutes of reporting load. Live test probes are opt-in. Match the commit hash on the run to your checkout. A cancelled, skipped or missing run provides no assurance for that revision.

The [Release Readiness Dashboard](testing-coverage.md) shows 13 release checks, 9 quality checks and 4 baseline groups. Some rows reuse results. Only the three isolated Go package suites report statement percentages.

| Check | What a Pass Covers |
| --- | --- |
| PostgreSQL / server | Runs the full server test selection in an isolated PostgreSQL 16 container, including password-required database access and file staging across three mounts. A separate restricted container runs Linux ownership and privilege checks. |
| PostgreSQL / db | Runs the database package, including account ownership, competing session revocations and password upgrades. It checks that a password upgrade preserves disabled accounts, externally owned accounts and newer passwords. Selected configuration, evidence, messaging and data-handling packages also run with the Go race detector. |
| PostgreSQL / assurance | Isolated PostgreSQL tests for accounts, workspace binding and reports, plus Go tests and vet for the reporting packages. The job checks for explicit passes of account, engagement, timing, privacy, archive and service tests. |
| Web and Extension | Tests the extension, translations, web application and static export. Chromium checks the compiled interface against synthetic responses, then opens a fresh panel with real Go account handlers and PostgreSQL. |
| Portable Panel Recovery | Verifies the downloadable Linux x86-64 kit against a disposable local database without Go on the recovery host. |
| Reporting Test Fixture | Uses temporary local services and synthetic accounts to check help, enrollment, independent review, export controls and persistence across recreation. |
| Documentation and Links | Checks packaged guides, translated instructions and other Markdown guides for missing local files, incorrect filename case, missing sections and inconsistent checkout instructions. It does not fetch external websites. |

Keep real passwords, tokens and customer data out of the fixtures and logs. See [Coverage and Limitations](#coverage-and-limitations) before interpreting a pass.

### Reporting Test Fixture

The test harness creates and removes temporary resources. It requires Node 24 and a disposable Linux container environment with Compose v2. There is no public reporting image or launch configuration. Run the test from the repository root.

```sh
node reporting/test-install.mjs
```

The test chooses a free loopback port, private temporary folder, unique image tag and two distinct Compose projects. It checks all 11 packaged guides in preview, including the maintenance register procedure. Managed mode simulates HTTPS proxy headers on loopback. The test creates an Administrator, Reviewer and Publisher, rejects reuse of the setup code, and uses the fictional Harbor Relay record. A return and revision require fresh acceptance. Checks cover stale actions, attempts at self-approval after role changes and export before approval.

After independent approval, the complete public JSON must match the expected fixture. The test empties the setup verifier and recreates both services with the same database. It confirms that internal details persist in the Reviewer’s record and remain absent from the public export. Reopening the report must block further export.

The test fixture does not expose the integrated audit API. The test expects HTTP 404 at that route and runs a read-only query inside the disposable database. Only a yes or no result leaves the database. A pass requires one approval and two exports on the approved revision by the same independent Publisher. Normal cleanup removes test containers, the temporary database, image tag and credentials.

The test uses its own disposable credentials. Never connect it to existing accounts, databases, backup files or services.

### Database Upgrade Checks

Run `node testing/release/postgres/migrate.mjs` to verify the [Debian to Alpine transition](reporting-database-migration.md) with two isolated PostgreSQL 16 clusters. Check for successful logical restore, unchanged account and audit data, multilingual content, session exclusion, restart, sequence continuity and refusal of a legacy volume before ownership changes. Custom extensions, collation-sensitive queries and production data need a site rehearsal.

The Dependency and OS Audit job builds the managed, integrated and inline database images, inspects the PostgreSQL version, checks package coverage and exercises the two locked JSON replacement wheels independently. See [Dependency Remediation](dependency-remediation.md) for scope and manual follow-up.

With the source checkout, run `node reporting/test-install.mjs --recovery` for a separate dump and restore. The check restores synthetic data without session rows into an empty project and verifies account identity, audit history, private content and the approved export. This is distinct from the restart test that reuses one database.

Eleven migration tests reconstruct older schemas in scratch databases. An earlier version reset the migration history but kept reporting tables that did not exist at that point. Reapplying their creation failed with PostgreSQL error `42P07`. The corrected fixtures omit the original three reporting migrations and any migration that depends on them, including the approval archive. Each final upgrade uses the complete application migration set. Published SQL and checksums are unchanged.

CI also requires `TestReportingMigrationUpgradeAndReopen` to pass. It checks that a synthetic local account, its stored password verifier and the migration history survive repeated opens after the upgrade. These checks do not validate an existing installation's data, backup or rollback plan.

### Browser and Account Checks

Run `node reporting/test-install.mjs --auth` for managed setup expiry, password rotation, forced reset and revocation tests. Expiry is simulated in disposable storage. Separately, the test UI runs with synthetic responses in Chromium, Firefox and WebKit. The accessibility job exercises keyboard focus and automated rules on selected Chromium screens. In Finding Review, the job scrolls evidence labels into view when the initial contrast check is inconclusive. It reruns the rule on each affected label. A violation fails the job. The log separates confirmed passes from checks that still need manual review. Inspect any remaining warnings at both desktop and mobile sizes.

The integrated panel has two additional Chromium checks.

The first browser check uses read-only synthetic data. It covers narrow and wide layouts, right-to-left and left-to-right sign-in, Assurance Center, six workspaces, six review checks and the seven-layer service view. The executive download must use the latest aggregate values and omit private detail. This check exercises screen behavior. It does not establish that the source evidence is true.

The second check uses the actual static panel, Go account routes and a fresh database. Chromium follows the first-use redirect, submits an invalid setup code, enrolls the shared panel account and signs in again. API requests check code retirement, session inventory, selective revocation, password rotation, rejection of the previous password and sign-out. The test also checks the private setup file and the Argon2id record. The test server exposes only account routes and static assets on loopback. It does not serve task or tool APIs.

The integrated reporting test uses a temporary HTTPS proxy with a synthetic workspace. API-only tests simulate trusted proxy headers. Neither verifies a real deployment.

### Component Checks

From the checkout root, use the Go version specified in `go.mod` and Node 24 for the web tests. Set `ARTEX_ASSURANCE_TEST_DSN` only to a disposable PostgreSQL database where the test account can create and drop an isolated schema. Without it, the PostgreSQL test skips. Check for a passing `TestPostgresReview/EngagementReports` line.

```sh
go test -count=1 -v ./internal/assurance ./cmd/reporting/... ./internal/passwordstore ./report
go vet ./internal/assurance ./cmd/reporting/... ./internal/passwordstore ./report
cd web
npm ci --ignore-scripts
npm run test:engagements
npm run test:auth
npm run test:navigation
npm run test:markdown
npm run test:i18n
npm run check -- src/app/assurance/engagements
```

In the web directory, use `NEXT_EXPORT=1 npm run build` in Bash. In PowerShell, set `$env:NEXT_EXPORT = '1'` and run `npm run build`. Confirm that the route list contains `/assurance/engagements`.

The reporting fixture checks all eleven offline help pages, including Upstream Maintenance, and their local links. A missing guide, broken anchor or stale installation offer must fail the check.

## Coverage and Limitations

Match the GitHub run to the exact revision. A passing job confirms the assertions it ran. It does not establish that every feature or deployment configuration works. The following boundaries apply to the fork's automated tests.

| Area | What Remains Untested | Why |
| --- | --- | --- |
| Full Panel Installation | The combined runtime image, worker and proxy startup, target activity and live operational workflows | The automated environment exercises account handlers, static pages and synthetic records in isolation. It does not deploy the bundled offensive toolchain. |
| External Model | `TestLiveContextReview`, private model quality and production billing | The server suite has no model credentials. A separate opt-in probe evaluates synthetic answers from one test model. |
| Sandbox Archive | `TestTaskArchiveSandboxDocker` and live worker archive and restore | The server suite has no Docker daemon socket or running worker and proxy images. The standalone reporting installation uses a separate database and no worker. |
| File Staging | Creating mounts from inside the server process | Docker supplies three separate filesystems before startup. The test verifies staging, rollback, deletion and cleanup without giving the application mount privileges. |
| Process Isolation | Direct execution of `TestExecDropShimNoNewPrivsHelper` | This is a child-process helper. The parent test launches it and checks the resulting privilege flag. Its direct skip is expected. |
| Production Environment | Your certificates, DNS, reverse proxy, secrets, retention schedules, backups, restoration and upgrades from existing data | The checks use fresh disposable services. Rehearse these controls on an isolated copy before deployment. |
| Browser and Platform Compatibility | Physical devices, native mobile apps, screen readers, complete WCAG conformance and other platforms | Three browser engines run the reporting test fixture with synthetic data. Integrated panel checks use Chromium. Selected viewports and automated rules cannot establish usability for all users. |
| Notification Delivery | Production email, chat and customer routing | Local fixtures and a separate optional HTTPS test receipt cannot establish production delivery. |
| Dependency Coverage | Application images, external tools and other builders | The audit covers tracked manifests and three PostgreSQL builds. The test image is temporary. |
| Operational Readiness | Long-duration production load, failover, live targets and physical OT environments | The local HTTPS workload is bounded and synthetic. See [Assessment Scope](assessment-review.md) before interpreting results. |

### How to Read Skips

The dashboard separately records checks, job groups and measured Go package coverage. An unexpected required skip blocks verification. Optional live and manual checks remain incomplete until verified. A failed prerequisite can cause a downstream skip. The historical skip policy below applies to the isolated Go suites.

Open the GitHub run summary for top-level pass and skip counts from each isolated Go invocation. The step logs name the skips. The counts exclude subtests and do not represent a code coverage percentage. A test process that exits before it prints totals can leave the summary incomplete. Check the job result first.

For a failed isolated test, CI extracts the parent test name even if a fixture emitted binary data. Subtest labels and private diagnostics stay inside the disposable container. Reproduce the named case with synthetic data before sharing any details.

The isolated suites fail on an unexpected top-level skip. Only the unprivileged server run permits skips for the Linux checks selected by the permissions step, the child-process helper and the two live integrations listed above. The separate permissions, panel, database and assurance runs require zero top-level skips. This rule does not cover optional subtests or other jobs.

The regular server job runs without root privileges. The separate permissions step reruns the Linux ownership checks in an isolated container and fails if one of those selected checks skips. PostgreSQL still runs as an unprivileged service account. A missing pass for the account, file staging, database authentication or named reporting checks fails the corresponding job. Counts for the server and permissions runs overlap. Do not add them together to calculate the number of unique tests.

A passing run does not include the full upstream build and release matrix. The race detector covers only selected support packages. The complete server suite runs without it. This workflow performs no production deployment or publication.

## Package Maintenance Checks

Open Administration > Package Maintenance in an enrolled panel. Search for `CVE-2026-124747` and check the matched topic, version minimum and copyable commands. Clear the search and open Verify Downloads. Reporting Help has the same [guide](package-maintenance.md) and a separate [migration page](reporting-database-migration.md) with local links. Confirm that the UI never executes a command. Run [database verification](package-maintenance.md#patch-postgresql-and-busybox) on disposable data. Installer, Helm and OrbStack references receive configuration checks only.

## Account Acceptance

These acceptance cases describe the isolated account test fixture. For the integrated workspace see [Local Accounts](local-accounts.md). Use separate browser profiles and synthetic credentials. Never log passwords or cookies.

| Test | Expected Result |
| --- | --- |
| Open a fresh workspace over HTTPS. | Set Up Administrator requires an unexpired installer code and a confirmed personal password. Missing or malformed setup files prevent first startup. |
| Verify the new password, then empty the mounted verifier file and restart. | The new password works. The setup code cannot be used again. No duplicate Administrator is created. |
| Create a second Administrator, Reviewer and Publisher. Attempt duplicate usernames differing only by letter case. | Each valid account requires a password change on first use. Duplicates are rejected. Standalone reporting offers only the three reporting roles. |
| Try to manage another user as a Reviewer and to load engagement content as Administrator. | Both requests are denied. Administrators cannot change their own role, disable themselves or reset their own password in Manage Accounts. |
| Review the synthetic sign-in admission and recovery tests. | The same client receives progressive delays and Retry-After. Another client remains independent. The last password slot stays available for administrator operations. |
| Sign in with one test user in two browser profiles. Choose Change Password in one profile. | Both sessions end. Only the new password can create a fresh session. |
| Use Revoke Sessions, Change Role and Disable Account in turn, with a fresh session before each action. | The affected user loses existing sessions. Disabled accounts cannot sign in. Enable Account permits a new sign-in. Prior contribution history remains intact. |
| Restore an isolated backup without session data. | Existing local accounts and their roles remain. Sessions must be recreated. Confirm that credentials and account status reflect the intended recovery point. |

For a database with a previous external binding, stop before running a normal upgrade. Rehearse the [account transition](local-accounts.md) on an isolated backup.

## Acceptance Checklist

Use [Harbor Relay](assessment-review.md#start-with-harbor-relay) for the version 2 checks. The common fixture in `internal/assurance/testdata/harbor.json` includes fictional internal data and the expected client projection. The Node and Go tests must agree on this fixture. The Docker build runs both sets of tests. Database integration still requires a disposable PostgreSQL instance.

| Test | Expected Result |
| --- | --- |
| Check the help links in the test fixture. | All ten local guide pages and their section links resolve. No standalone Docker installation is offered. |
| Filter Harbor Relay by L1 through L7. | Each layer shows a matching objective. Totals stay at two in scope and one excluded. |
| Compare All Evidence with Client Evidence. | The internal E-08 produces an 8 to 16 minute estimate. The released facilities acknowledgment remains unknown. Cloud Service stays at eight minutes. |
| Change the facilities basis to Observed and record the approval reference. Switch back to Simulated and confirm the reset. | Both operational determinations return to Unverified and the previous reference clears. |
| Inspect the six explanations and revise an AI-assisted statement. | Each check gives a reason. Revisit the disposition after changing wording. The internal AI text stays out of the report. |
| Try a narrower retest, then a comparable retest with new public evidence. Withdraw the new citation. | Only the comparable case with fresh evidence can be verified closed. Withdrawal invalidates that decision. |
| Upgrade a synthetic legacy draft and save. | Original records remain readable. The upgraded draft starts with private evidence and cannot be downgraded through a stale client. |
| Edit a fictional observation in Local Preview and reload. | All six screens work and the example resets. Preview edits are temporary. |
| Open Red Team Log at desktop and mobile widths. Filter by source team and select a record. | The selected record, source and linked findings agree. Keyboard focus is visible and labels are readable in Title Case. |
| In the example, remove a cited record and inspect Finding Review. Remove a notification receipt. | The removed reference drops out of affected findings. Notification becomes Unverified. No closure time is inferred. |
| Use two distinct managed accounts with one matching role each. Try a third account without either role. | Reviewer and Publisher see the same assigned workspace. The third account cannot read report content. |
| As Reviewer, save a draft with a handover and open it in two browser sessions. Have the other user accept the handover, then try to save the older copy. | The stale write receives HTTP 409. Unsaved edits stay visible. Reload the current revision before proceeding. |
| Submit a complete record, return it as Publisher, revise it and submit again. | The return reason is visible. A content change requires fresh acceptance if a handover is present. An editor cannot approve, even after a role change. |
| Compare the AI wording, client text, sources and limitations. Try a draft without attribution. | The incomplete draft blocks submission. No request to a model service is made. |
| Approve as an independent Publisher. Print both sections and download JSON. | The file name follows `ARTEX-2.0-Report-<id>-r<revision>.json`. The executive outcome and appendix correspond to the approved revision. Search the files for a unique internal test marker placed in the handover and AI draft. It must be absent. |
| Reopen the record while the Publisher still has the approved screen open. | A stale export is rejected. A new review is required. Copies already downloaded remain outside application control. |
| Test sign-out, expired sessions, workspace binding, retention and recovery. | A signed-out browser cannot reopen protected content. A different binding cannot reuse the same database. The recovery rehearsal restores records without restoring sessions. |

## Account API Contract

Paths are relative to `/api/assurance/`. Use the configured HTTPS origin, browser session cookies and JSON requests. Never put usernames, passwords or account IDs in URLs. These endpoints apply to managed accounts only.

| Request | Contract |
| --- | --- |
| `GET access` | Check managed mode and authentication. An unclaimed workspace returns `setupRequired: true`. Signed-in managed users receive their username, opaque account ID and role. |
| `POST login` | Send `username` and `password`. For initial setup, send `admin`, the setup code as `password` and a distinct `newPassword` together. HTTP 428 requires a password change before sign-in. Success returns 204 and sets the session cookie. |
| `POST password` | Supply `password` and `newPassword`. Success returns 204, revokes the user's sessions and requires sign-in again. |
| `POST logout` | End the current session. |
| `GET accounts` | Administrator only. Returns account ID, username, role, enabled state, password-change requirement and sign-in pause status. |
| `POST accounts` | Administrator only. Send `action` and the fields below. Success returns 204. |

| Action | Other JSON Fields |
| --- | --- |
| `create` | `username`, `password`, `role` |
| `reset` | `id`, `password` |
| `role` | `id`, `role` |
| `enable`, `disable`, `revoke` | `id` |

Use the account ID string from the current list. HTTP 400 indicates malformed data or an unacceptable password, 401 an invalid login or missing session, 403 denied access, 404 a missing account, 409 a conflict and 429 a temporary limit. Avoid automatic retries of authentication or account changes.

## Reporting API Contract

The original format has no version field. New drafts send `version: 2` and use `responses`, `objectives`, optional `operations` and event-level visibility. An omitted publication flag is private in version 2. The database representation is internal. Use the HTTP shape in the shared fixture. Do not write stored JSON directly or send the client projection back as a draft.

Paths are relative to `/api/assurance/`. Only signed-in managed Reviewers and Publishers can use engagement records. The server takes the workspace and actor from the session. Do not supply a workspace selector. The service treats a record as one reviewed unit.

| Request | Purpose |
| --- | --- |
| `GET engagements` | Newest record IDs first. Show 50 rows. A 51st indicates that another page exists. Pass the last displayed ID as `before` to continue. |
| `GET engagements/{id}` | Load the current revision including internal review fields. IDs are decimal strings. |
| `POST engagements` | Submit an action. Use a JSON body, the saved ID, and the numeric revision. A new save starts with ID `"0"` and revision `0`. |

| Action | Allowed Caller and Effect |
| --- | --- |
| `save` | Reviewer. Send `data` with the complete record. A save clears prior handover acceptance. |
| `accept` | A different Reviewer or Publisher acknowledges a saved handover. |
| `submit` | The last saving Reviewer attests to a complete draft with `attest` set to true. |
| `return` | An independent Publisher chooses `evidence`, `wording`, `sensitive` or `timing` as the reason. |
| `approve` | An independent Publisher attests to the submitted revision. |
| `reopen` | Reviewer withdraws a submission or approval and returns the record to draft. |
| `export` | A non-contributing Publisher requests the current approved client snapshot. The server verifies its digest. The export does not change the revision. |

The server records allowed actions and record references in the audit store. It uses the same transaction for changes and their audit entries. A failed audit write prevents the change. The integrated Audit History shows these events to eligible accounts. The standalone service stores them without exposing an audit endpoint.

Invalid data returns HTTP 400. A missing session returns 401, a forbidden action returns 403 and an unavailable or expired record returns 404. A stale revision returns 409. A service or storage failure can return 503. See [Troubleshooting](reporting-faq.md) before retrying a write.
