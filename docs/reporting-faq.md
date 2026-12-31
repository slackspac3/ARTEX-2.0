# Reporting FAQ and Troubleshooting

[Integrated Workspaces](../reporting/README.md#integrated-workspaces) · [Workspace Guide](red-team-workspaces.md) · [Verification Guide](reporting-verification.md)

## Installation FAQ

[artex-install-status-begin]: #

The CLI remains the intended installation method for ARTEX 2.0.

| Method | Scope | Status |
| --- | --- | --- |
| CLI | The full application runs directly on the host. A complete installation has not been verified. | Unverified |
| Docker | The fork no longer offers a reporting-only image. There is no verified full application image. | Withdrawn |

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit.

[artex-install-status-end]: #

### What Happened to the Reporting Docker Option?

The separate reporting image and user-facing Compose files have been withdrawn. They provided only an editor, without the rest of ARTEX 2.0. In an existing panel, open [Integrated Workspaces](../reporting/README.md#integrated-workspaces). Keep any existing standalone database and recovery material intact. There is no automatic data transfer.

### Why Do I Still See Docker in CI?

CI uses disposable containers to test reporting and database recovery. These are temporary test resources. Docker has been withdrawn as a user installation option. Running container commands from a terminal does not verify the native CLI installation.

### Does a Green Check Verify the Full Application?

Read the job name, revision and result together. A green check applies to the tests that ran. The database audit checks package inventories, and the reporting checks use synthetic records. Neither proves a complete application installation. Look for separate verification of each path and check [remaining gaps](reporting-verification.md#coverage-and-limitations).

### How Do I Know Which Build I Have?

Record the repository owner, commit, artifact name and checksum before comparing results. An upstream release and a fork commit have different origins. A matching checksum confirms file integrity. Check the revision inside the audit or coverage report to identify the commit tested. Keep tokens, passwords, environment files and real customer data out of support requests.

### What if a Docker Privacy Check Fails?

Stop sharing the affected build. The check uses fictional files, so a failure alone does not show that a real secret was exposed. Review the affected ignore policy and the location of your own secrets. If a real credential reached a shared image, builder or cache, follow the appropriate incident process and rotate that credential. A corrected ignore file only affects future builds.

### Why Does the File Check Say INCOMPLETE?

The command checks known filenames in one directory. Check for a typo, missing permissions, an empty directory or an unsupported platform. Windows needs a manual review of Effective Access. Exit 2 means the check could not finish. Exit 1 means review the entries it flagged. A pass still requires checking the expected owner, service access and any absent files. See [Privacy Checks](../INSTALL.md#privacy-checks).

### Can I Check Git Without Docker?

Yes. From the repository root, run `python3 -B .github/ci/check-build-privacy.py --git-only` with Git and Python 3.10 or later. This checks temporary fictional files only. A tracked file can still appear in Git after an ignore rule changes. Keep real secrets outside the checkout. See [Outstanding Verification](../INSTALL.md#outstanding-verification) for the scope of each path.

### What if the ZIP Check Fails?

Stop before extracting, opening or loading the contents. Match the repository, run attempt, full commit, artifact type and ZIP digest. A checksum for an individual file cannot verify the entire ZIP. Use the attempt that produced the download. Download the same artifact again and follow [Verify Downloads](package-maintenance.md#verify-downloads). If it still fails, keep the file isolated and report the run ID and error privately. Never replace the expected digest with one computed from the suspect ZIP.

## Package Updates and Downloads

### Why Do I See Only the Reporting Editor?

An older standalone workspace or a test fixture shows only the editor. A role change or setup code cannot add the main panel. Check the repository, revision and [installation scope](../INSTALL.md#installation-scope). Keep existing records and credentials protected. Follow [legacy recovery guidance](reporting-database-migration.md) before retiring a service.

### Why Are Releases and Packages Empty?

The fork's CI uploads two kinds of evidence, `dependency-audit-<attempt>` and `testing-coverage-<attempt>`. They contain the audit and readiness results. A separate `panel-recovery-linux-amd64-<attempt>` ZIP contains the local panel recovery helper. The workflow does not publish a GitHub Release, application image or registry package. Older run artifacts can remain visible until expiry. See [Verify Downloads](package-maintenance.md#verify-downloads).

### What if Dependency and OS Audit Fails?

Open the verified audit ZIP for that run and match the package, installed version, affected manifest and fixed release. A single advisory can occur in several lockfiles. See [Dependency Remediation](dependency-remediation.md#availability-update) for the WebSocket library update and the remaining dependency constraints. Do not waive the severity check.

### Why Is BusyBox Still at r9?

Check the running container and its image ID. A restart alone keeps the existing image. Compare it against the verified replacement after a planned recreation. Check for local overrides or old tags. An old fixture or the original parent in a cache is separate from the running container. Follow [Package Maintenance](package-maintenance.md#patch-postgresql-and-busybox).

### What If the Database Image Will Not Start?

If Compose rejects `dockerfile_inline`, check the Compose plugin version and BuildKit. If Helm reports `ErrImageNeverPull`, verify that the patched image is preloaded on the selected node or use a reviewed private digest with the correct pull policy. Never bypass package verification. For a legacy reporting cluster preserve the original volume and follow [Database Migration](reporting-database-migration.md).

## Availability and Report Recovery

### Can I Use the Browser Extension With Managed Accounts?

No. When `ARTEX_ENTERPRISE_CONFIG` enables the managed gate, capture from the extension is unsupported. The extension uses its own origin and panel token. Managed requests require a same-origin browser session and the reporting cookie. HTTP 401 or 403 is expected. Use the managed web interface for supported review tasks. Keep origin and cookie checks enabled. Do not share cookies, proxy around the gate or disable managed accounts to restore capture.

### Why Is Health Green When the Database Is Down?

An unauthenticated GET to `/api/health` checks the running process. The database-backed `/api/ready` controls readiness. If readiness is 503, stop routing work to that instance and check the database connection, migration state and workspace binding. Restarting healthy panel processes will not restore database access.

### How Can I Recover Access Without Installing Go?

For managed users, a second Administrator uses Manage Accounts. For the separate panel account, follow [Recovery on a Host Without Go](local-accounts.md#recovery-on-a-host-without-go). Use the Linux x86-64 ZIP from a trusted run on main. A wrong platform, missing execute bit or changed file stops recovery. Verify the ZIP and manifest before restoring execute permission. Never run a mismatched helper.

### Can I Recover an Unsaved Draft?

Save Before Timeout lets a Reviewer save during the five-minute warning. If Draft Locked appears, use Resume Draft in the same tab within five minutes. The exact same account and workspace are required. A closed or refreshed tab cannot restore unsaved edits. Check the saved revision before retrying after a connection failure.

### Why Did My Text Fail Validation?

Look for the named field and item number. Shorten the text or remove unsupported control characters in the report copy. Persian joiners and combined emoji are supported. Invisible joiners alone cannot satisfy a required field. Keep the source evidence unchanged.

### What Does Shared Administration Mean?

One Administrator appears in retained account activity for both signers. Ask an independent custodian to confirm who used each account before approval. In Client Report, open Approval History to compare approval time, aliases and the public report digest. Missing records leave oversight unknown. An archived copy never restores export permission. See [Review an Approved Version](red-team-workspaces.md#review-an-approved-version).

### Where Are the Remaining Review Items?

The [weekly review](upstream-maintenance.md) lists unresolved controls, verification owners and the current limits of automated testing. A green dashboard does not certify a production deployment.

## Authorisation and Audit Questions

### Why Was a Scope Change Refused?

A URL, path, host with a port or unsupported service field could lose its limit in host-wide scope. The server refuses that request. Do not strip the limit. Preserve the signed brief and withhold approval until the service boundary is verified. A goal or destination change cannot grant permission.

### Why Did an Approval Return HTTP 422?

An older client may have asked to grant host access alongside a decision. The combined option has been retired. For that refusal no decision is saved, including in a batch. Confirm that the panel matches the server revision, refresh and review the pending records. A denial still works.

### Why Was the Approver Rejected?

The server takes the approver identity from the authenticated session and the address from the trusted request context. A single or batch submission that supplies its own actor fields receives HTTP 400 and stays pending. Check the client revision before reviewing the request again. A rejected submission must never appear as a saved decision.

### What Does Domain Exclusion Review Required Mean?

One or more active historical blocks cannot be carried forward with confidence. The message gives counts and categories. Preserve the originals, compare the prior and current decisions on an isolated copy and keep the policy on hold. See [Historical Exclusions](authorization-audit-review.md#historical-exclusions).

### How Do I Check Whether a Change Was Saved?

In Assurance Center > Audit History, find the Request ID. The managed response exposes the same reference as `X-ARTEX-Audit-ID`. A Panel Response of HTTP 202 records acceptance. A Database Commit confirms a saved transaction on a covered handler. It may be a saved denial. Check each item in a mixed batch.

### Why Is a Response or Commit Missing?

The latest 100 events can split a group. Older records, retention, a disconnect, an uninstrumented handler or a failed audit insert can leave a gap. Check the source record and restricted server logs before retrying. A failed response can follow a successful commit. See [Reading Audit History](authorization-audit-review.md#reading-audit-history).

## Evidence and Governance Questions

### Why Did a Goal Reopen After a Finding Was Deleted?

The panel rechecks the remaining proof before committing deletion. With no eligible proof left, the goal reopens. Another valid proof can keep it met. A database error cancels both changes. Review older goals and previously approved reports separately. This fix leaves historical approvals intact.

### Why Does Archive Coverage Say Unknown?

Older archives and snapshots without a measured traffic export do not contain all three counters. Record the gap in Shift Handover. A checksum cannot establish that the original capture was complete. See [Archive Coverage](task-archive-storage.md#archive-coverage).

### Why Did the Key Check Fail?

Verify the database identity and use the same reviewed revision for the tool and the migrated database. Missing, changed or pending migration history blocks rotation. A passing check leaves keys untouched. If publication was interrupted, keep the recovery files private and follow [Recover From Interrupted Rotation](OPS.md#recover-from-interrupted-rotation).

### Why Are Some Sessions Missing From Retention Review?

The pilot only counts sessions tracked in the current workspace. Older, restored and mixed histories can be absent. An open browser does not establish recent activity. The age threshold uses saved writes and changes no records. Verify evidence holds with the custodian before making a retention decision. See [AI Governance](ai-governance.md).

### Why Is the Estimate Different From Our Invoice?

Resource & Cost applies your two hypothetical USD rates to the selected window. The calculation omits provider-specific pricing tiers, cache discounts and other adjustments. Check the [calculation](ai-governance.md#cost-estimate) and the provider’s billing period. Errors alone cannot establish a rate-limit event.

### Does a Request Receipt Prove Approval?

No. A Panel Request records an attempt. Check the matching response, any confirmed transaction and the independent outcome evidence. See [Authorisation and Audit Review](authorization-audit-review.md).

## Maintenance Questions

### How Can I Sign Out a Lost Device?

In the panel, open Account Security. Compare the sign-in time and browser in Other Sessions, then choose Sign Out Session and confirm your password. Use Next Page to see more entries. If several sign-ins look alike, Sign Out Other Sessions ends all other active panel sessions. A browser name alone cannot identify a device. Refresh after a timeout. For suspected password exposure, follow the [security guidance](../SECURITY.md#panel-administrator-password). Managed reporting accounts use [Manage Accounts](local-accounts.md#manage-accounts) separately.

### Why Does the Panel Return to Sign In?

Check whether a reverse proxy requires HTTP Basic authentication on `/api/`. Basic and bearer credentials compete for the same `Authorization` header. Ask the proxy owner to preserve the panel bearer header and the reporting cookie, enforce HTTPS and keep the API protected. In managed mode, verify that the reporting Administrator session is still valid. Never paste cookies or tokens into a support ticket.

### Why Is First Output Missing or Earlier Than the First Visible Word?

A stream can emit a nonempty event before it displays text. Unmeasured calls, including older records, show a missing value. A measured zero means less than a millisecond. The newest 200 calls in the selected window can have fewer than 200 measurements. When a workspace is enrolled, earlier unbound records stay outside the sample. See [Model Timings](model-telemetry.md) for access rules and examples.

### Does a Prompt Size Warning Mean the Request Failed?

No. The first request exceeded an estimated quarter of the configured window. The estimate uses bytes and may differ from the billed token count. The warning records counts and role without changing settings or sending an additional request. See [Prompt Size Warnings](local-models.md#prompt-size-warnings).

### Why Was New File Refused?

The file may already exist, including a file just created by another editor. Refresh the tree, inspect the existing file and choose another name for a separate file. New File preserves existing content.

### What Should I Check After an Upgrade?

Confirm a restorable backup first. Check the [history index and timing columns](ARCHITECTURE.md#history-index-and-timing-columns) if startup reports a lock timeout or an invalid index. On macOS, verify the backup destination is writable and inspect the published file before relying on it. A failed service request may omit the URL and response body for privacy. Share the time, stage and status with the administrator and keep any private diagnostics local.

## Security and Evidence Questions

### Which Password Should I Reset?

For the local `ARTEX` panel account, follow [Panel Password Recovery](local-accounts.md#panel-password-recovery). For a named Assurance Center account, ask another local Administrator to use Manage Accounts. An empty database requires initial setup. A new setup code cannot replace an existing password.

### Why Did Recovery Stop Before Writing?

Choose at least 15 characters and at most 72 UTF-8 bytes. Avoid control characters and all-whitespace input. Use the hidden prompt instead of `-p`. If Go is unavailable, use a trusted, matching [prebuilt helper](local-accounts.md#recovery-on-a-host-without-go). Check the database client, database selection, file permissions and schema. A failed transaction must leave the old account and sessions together. Do not share passwords, hashes or connection strings in tickets.

### Why Am I Asked for a New API Key?

A saved secret belongs to its original destination. After a provider, base URL or proxy change, verify the new destination independently. Supply a replacement credential for that destination. For sync, save the intended URL with the new key. If a concurrent edit triggers a conflict, reload the current configuration and compare it with the draft. Never paste a key into a support message.

### Why Did Notification Delivery Stop?

The destination changed scheme, host or effective port during a redirect, or the base URL was invalid. Confirm the final approved HTTPS endpoint with its owner. For Telegram, omit embedded credentials, query parameters and fragments. Verify with synthetic data and a test receiver. Do not turn off validation or copy a token into a URL.

### Why Are Previous Results Missing After Switching Companies?

The interface clears stale results and selections while the new view loads. Check the company, filters and load status before treating the view as empty. Retry a failed read. If any data from another company remains visible, stop the review and report it without copying client data. A sign-in prompt in Assurance Center is separate from panel sign-in.

### Why Was Initial Approval Refused?

A public suffix covers unrelated organisations. Review the signed authorisation and ask the engagement owner to correct the record. Existing approvals are unchanged and require their own review.

### Does a Matching Checksum Prove Who Sent the Evidence?

No. For a signed evidence ZIP, obtain the trusted public key independently and follow [Detached Signatures](vulnerability-traffic-evidence.md#detached-signatures). Treat missing signature material as unverified authorship. Quarantine a mismatch and contact the evidence custodian. A verified signature confirms the signed bytes, not the accuracy of a finding or the client’s approval.

## First Checks

The [reporting checks](reporting-verification.md#automated-checks) use a disposable test environment. They never connect to the workspace you are troubleshooting.

### Where Is the Test Report?

Open the [Release Readiness Dashboard guide](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/testing-coverage.md#find-a-report). Download the report for the correct commit and attempt. Check the artifact upload step if it is missing. After a partial rerun, use the newest dashboard and match each supporting artifact to its originating job.

### Why Does a Green Run Still Need Review?

Critical and high findings fail the dependency audit. Review lower severities, unknowns and [audit limitations](dependency-remediation.md) in the context of the release. Check `advisories.json` for the exact image ID, versions and findings. Live AI and notification probes require dedicated test credentials. Touch emulation cannot replace physical review. See [Release Checks](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/testing-coverage.md#release-checks).

### What If the Reporting Screen Stays Blank After a Local Build?

Check that the integrated editor and API match the same revision. Refresh your session after an update. If the problem persists, record the failing request path and HTTP status without sharing cookies, tokens or private responses. Report the issue with a fictional example.

### Why Is a CI Check Missing or Cancelled?

Open [ARTEX 2.0 CI](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml) and compare the full commit hash. A newer push to the same branch or pull request can cancel a superseded run. On a new fork, review the workflows and confirm GitHub Actions is enabled. A green preview health check alone does not verify administrator setup.

### What if the Reporting Test Fixture Stops Early?

Check Docker Engine, Linux container mode, Compose v2, Node 24, disk space and access to dependency registries. If the database starts but reporting fails, check that Docker can mount temporary files and that both container users can read them. If the test was forcibly interrupted, use `docker compose ls -a` to identify the random `artexqa` projects. Confirm the exact test project and its volume before cleanup. Never remove a real reporting volume to retry a check. Keep passwords, setup codes and cookies out of bug reports.

### Why Do Some Server Tests Skip?

A regular server test process cannot check every Linux ownership change. The permissions step repeats the applicable cases in a restricted container. The child-process helper runs through its parent. Two opt-in integrations require an external model or live sandbox. Open the run summary for counts and the failed step log for the test name. An unexpected top-level skip fails the isolated suite. Check [How to Read Skips](reporting-verification.md#how-to-read-skips) and reproduce the same suite with disposable data before changing the test environment.

### Can the Panel Browser Check Pass While My Installation Fails?

Yes. It uses loopback, an empty database and real account routes. It does not exercise your HTTPS origin, full runtime image, existing records or external services. Check the exact failed component first. Avoid deleting a database, sharing a setup code or granting extra container privileges as a troubleshooting step.

### Why Is Browser Compatibility Still Installing Packages?

Check the step name. Install Browser System Dependencies uses the Ubuntu package mirror. Install Chromium, Firefox and WebKit downloads the engines. No reporting assertion has run until Verify the Reporting Interface in Three Browsers begins. Check the last log entry and any download errors. A slow mirror does not indicate an application failure. After a timeout, confirm the service has recovered and rerun the affected checks for the same revision.

### What Does a Contrast Review Mean?

Some Finding Review labels start outside the visible part of the evidence list. The accessibility check scrolls these labels into view and checks their contrast again. A violation fails the job. A remaining manual review means the check could not confirm the result. Inspect that label at desktop and mobile widths. Human accessibility testing is still required.

### Check a Running Installation

Record the source revision, last known good backup, workspace and first failing request. In an existing integrated environment, check that the API and editor share a revision and that the intended account has the expected role. A readiness response cannot establish that reports are saved. Use only synthetic records for troubleshooting.

## Installation and Startup

| Symptom | What to Check | Recovery |
| --- | --- | --- |
| Reporting Compose file missing | Is a bookmarked guide for a retired package? | Review [Installation Scope](../INSTALL.md#installation-scope). Preserve any old environment. Do not substitute CI fixtures. |
| No image in the Actions downloads | Are you looking at an audit or coverage ZIP? | Audit and dashboard ZIPs contain evidence. The panel recovery kit is a separate maintenance tool. No application image is included. |
| A preview appears instead of saved reports | Is this Local Preview or an older standalone workspace? | Check access with the existing administrator. Never connect a legacy volume to the panel to recover records. |
| An integrated page is blank | Check the editor revision and browser console. | Reload after confirming a matching web and API version. Keep sensitive data out of diagnostics. |

## Accounts and Database

| Symptom | Likely Cause | Recovery |
| --- | --- | --- |
| `Existing database needs a logical restore` | The cluster predates the new image or initialization did not complete | Stop. Keep the original volume and use [Database Migration](reporting-database-migration.md). Never create a marker manually. |
| Reporting database unavailable | Failed initialization, mismatched password or unexpected schema | Have the database owner verify availability, credential rotation history and schema compatibility. Preserve the original volume. |
| Local account setup failed | Invalid settings, expired verifier or incompatible workspace binding | Verify the [managed account settings](assurance-center.md#manual-accounts), exact HTTPS origin, workspace and retention limits. Do not print credentials. |
| Existing volume was enrolled with external accounts | An older deployment has a different workspace binding | Stop writes and preserve the original volume. Verify an isolated backup and follow the [planned account transition](local-accounts.md). Never remove the binding to force startup. |
| HTTP 403 before sign-in | Host or protocol differs from the configured origin | Use the public HTTPS URL. Preserve the exact Host and overwrite X-Forwarded-Proto at the trusted proxy. Do not browse the managed API through the raw loopback address. |
| A migration reports “relation already exists” or SQLSTATE `42P07` | The schema may disagree with recorded migration history | Stop writes and preserve a backup. Confirm the database, application revision and migration history on a separate copy. Do not delete tables, reset migration history or edit published SQL. The [test fixture correction](reporting-verification.md#database-upgrade-checks) applies only to disposable tests. |
| Records disappear after restart | Preview was used, a different project volume was mounted or retention elapsed | Check the installation mode, Compose project name, volume and last change time. Stop writes before any recovery. Never delete a volume as a troubleshooting step. |

## Sign-In and Account Problems

### Why Is There No Sign In Button?

Local Preview holds fictional data in memory. Named access requires a configured workspace in the [integrated Assurance Center](assurance-center.md#manual-accounts). Confirm the intended origin and access with the workspace administrator.

### How Do I Sign In for the First Time?

The first account on a fresh managed workspace is `admin`. Enter the workspace-specific one-hour Setup Code, choose a new password, confirm it and select Set Up Administrator. If the code is lost or expired, follow [Expired or Lost Setup Code](local-accounts.md#expired-or-lost-setup-code). The verifier file cannot be used as the code. Other accounts receive a temporary password from an Administrator and use Set Your Password at first sign-in or after a reset. There is no public registration.

### Why Is a Username or Password Rejected?

- Usernames use 3 to 64 ASCII characters, start with a letter and may include digits, dots, underscores and hyphens. They are normalized to lowercase. A disabled account retains its username.
- Passwords require at least 15 Unicode characters and at most 72 UTF-8 bytes. Some characters occupy more than one byte. Avoid control characters and all-whitespace values. Check that both password fields match. Use a different value from the temporary password.
- If sign-in returns HTTP 429, wait for the displayed delay before retrying. The [managed sign-in guard](local-accounts.md#managed-sign-in-availability) applies to a client address, which may be shared by several users.
- A disabled account must be enabled before use. A password reset alone does not enable it. Check that the intended role is assigned.

### How Do I Recover Access?

A different Administrator can open Manage Accounts, select the affected username and choose Reset Password. Send the new temporary password privately. The reset ends current sessions and clears a sign-in pause. A user who knows the current password can choose Change Password, then Save Password and sign in again.

If the only Administrator is unavailable, follow the [account recovery guide](local-accounts.md). Changing the verifier file cannot reset an existing account. Preserve the volume and a verified backup. Do not delete user records or initialize a new database over the old one.

### Why Does the Browser Return to Sign In?

The managed session expires after 30 minutes. A password reset, password change, role update, disablement or Revoke Sessions can end access earlier. Check that the browser accepts secure cookies, that the URL matches the configured HTTPS origin and that the proxy preserves Host, Origin and cookies. Never send anyone a session cookie. If Draft Locked appears, resume before reloading. Otherwise reopen the saved revision after sign-in. Unsaved edits are never stored automatically.

### Why Can I Manage Accounts but Cannot Open Reports?

The Administrator manages users. Reviewers write reports and independent Publishers approve them. Use separate named accounts for those roles. Changing an author's role does not make that person an independent reviewer of their own work.

## Review and Export

### Why Is Save Draft Missing?

Local Preview holds a fictional example and edits in the current tab only. In managed mode, sign in as a Reviewer. A submitted or approved record must be reopened before it can be edited.

### Why Is Submission Disabled?

Read the checklist in Finding Review. Complete every finding, link visible evidence and check each objective in Engagement Brief. Include the source, sanitized draft, explanation and reviewer decision for AI-assisted content. Save and check the attestation. A handover must have both fields completed and a different account’s acceptance. Reload the record after acceptance. The last saving Reviewer submits the record.

### Why Are Service Coverage and Multiple Responses Missing?

Confirm that the API and browser use the same revision. The Infrastructure & OT Example button is available in Local Preview. Original records use the legacy format. Choose Upgrade Draft in Engagement Brief on an editable record. Saving converts the draft permanently and requires review of each event before publication. Read the [upgrade guide](../reporting/README.md#upgrading-existing-reports) first.

### Why Did a Citation or Response Disappear From the Client Report?

Review Include in Client Report for the event. Editing a published field clears this selection. The report excludes responses with no included records and omits private citations. Check Client Evidence in Joint Debrief. Review the alias and summary before selecting an event again.

### Why Is a Safety Decision Unavailable?

An OT or Facilities objective adds the operational review. All such objectives must be Observed before impact can be confirmed. A confirmation requires the owner's approval reference. Preserve the actual evidence basis even when it limits the conclusion.

### Why Did a Retest Return to Pending Validation?

Closure needs Comparable scope and a published record distinct from the initial supporting evidence. Check changed visibility, removed citations and scope changes. Document any unresolved difference in Decision Rationale. See [Remediation and Retest](assessment-review.md#remediation-and-retest).

### Why Is the Notification Time Unverified?

Check the record types and UTC timestamps. The response timeline requires an Alert Created record and the corresponding endpoint. General observations and the exercise end time do not establish alert closure.

### Why Is Approval Missing?

Use a Publisher who never edited the engagement. Changing a contributor’s role later does not remove the separation check. The current revision must be submitted and the Publisher must independently attest.

### What Does a Version Conflict Mean?

Another change reached the server first. Stop editing, coordinate with the other reviewer and preserve any necessary notes in your approved internal process. Reload Record fetches the current revision and discards unsaved changes after confirmation. Recheck every claim before resubmitting.

### Why Is Print Blank or Download Unavailable?

Use Print Full Report from an approved record in a Publisher session. Printing the internal screen directly is intentionally suppressed. Check the browser’s download controls, the current revision and session expiry. Reload after an approval or a return. A reopened report needs fresh approval.

### Does the App Contact an AI Provider?

The reporting screens compare reviewer-supplied wording with the proposed client statement. Six local checks explain scope, timing, evidence, operational impact, publication and retest concerns. No model request is made. These checks cannot verify a claim or guarantee redaction.

### What Should I Include When Reporting a Problem?

Include the commit, installation mode, OS, Docker and Compose versions, affected workspace screen, approximate UTC time, HTTP status and redacted error. Reproduce with fictional records if possible. Exclude passwords, bootstrap files, cookies, account and workspace identifiers, client reports, evidence, private notes and unredacted logs. Follow the [security reporting policy](../SECURITY.md) for sensitive issues.
