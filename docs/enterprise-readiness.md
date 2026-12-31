# ARTEX 2.0 Enterprise Readiness

[artex-install-status-begin]: #

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

Review [Outstanding Verification](../INSTALL.md#outstanding-verification) per path. [File and build checks](../INSTALL.md#privacy-checks) and [verified downloads](testing-coverage.md#verify-the-downloads) support component review. Only the panel recovery ZIP contains an executable. The CLI has no complete acceptance run. Docker is withdrawn as a fork installation option.

Use the [Release Readiness Dashboard](testing-coverage.md) to record which technical checks passed. Capture manual acceptance for the production environment, live integrations and accessibility alongside it.

[Integrated Reporting](../reporting/README.md#integrated-workspaces) · [Six Workspaces](red-team-workspaces.md) · [Verification](reporting-verification.md) · [FAQ](reporting-faq.md)

Start with [Coverage and Limitations](reporting-verification.md#coverage-and-limitations). Record the tested commit alongside your evidence for backup recovery, access reviews, proxy configuration and restore rehearsals.

For reporting acceptance, validate role separation, retention, stale-record conflicts and the client export boundary with fictional records. Verify local sign-in, forced password changes, HTTPS proxy behavior and recovery in your own environment before admitting client data.

In the [version 2 review](assessment-review.md), use the fictional Harbor Relay exercise to compare internal and client timelines. Verify that a withheld receipt stays out of the client appendix and that simulated OT evidence cannot confirm physical impact. Require a comparable scope and new client-visible evidence before accepting a verified retest closure. Record the human reviewer’s decision.

This fork is a candidate for internal evaluation. The original panel uses a shared `ARTEX` account. Its numeric ID cannot identify an individual. The optional [Assurance Center](assurance-center.md) uses named local accounts, a workspace boundary, independent review and aggregate reporting. In managed mode, a signed-in local Administrator must still complete the panel’s own sign-in. Keep real client data out of a pilot until identity, isolation, audit and retention requirements are verified.

## Managed Account Controls

Use [Local Accounts](local-accounts.md) and [Manage Accounts](assurance-center.md#manage-accounts) to provision users. Verify first-use enrollment and password rotation, administrator recovery, session revocation and role separation over HTTPS. App users sign in locally with a username and password. Assess whether that meets the organization’s access requirements before approving deployment.

For deprovisioning, disable the account and verify denial in all open browser sessions. Retain its historical audit and review references. Rehearse recovery with a second authorized Administrator. See the [account acceptance checklist](reporting-verification.md#account-acceptance).

## Account Security

Require evidence for [all ten safeguards](fork-differences.md#ten-upstream-safeguards), including transaction rollback, cross-company UI state and notification destination checks. The recovery helper must use the same [account policy](local-accounts.md#panel-password-recovery) as the panel. Browser state checks cannot prove server-side isolation.

These controls apply only to the original panel account. Open the profile menu and select Account Security. The first row represents the session used to load the view. The remaining rows cover the same account only, in a stable order for paging. Times are displayed in the browser's local time zone. Refresh before relying on a snapshot.

On a fresh database, follow [Set Up the Panel Administrator](../INSTALL.md#set-up-the-panel-administrator). Confirm that the account is `ARTEX`, the one-time token file disappears after setup and restarting the service leaves the password intact. Verify that the setup flow cannot be reused. In managed mode, also check that only a signed-in reporting Administrator can reach panel sign-in.

Use a unique password of at least 15 Unicode characters and at most 72 UTF-8 bytes. Existing bcrypt credentials can be upgraded to Argon2id at sign-in. Replace weak passwords with Change Password. The [storage details](ARCHITECTURE.md#original-panel-authentication) describe the verifier and upgrade boundary.

- A signed token and an active database session are required. The server rechecks the current row when reading the list. Invalid sessions receive 401, unmanageable legacy tokens receive 403 and an unavailable store returns a service error.
- Each page shows the current row and up to 19 others. Use Next Page and Previous Page to review [Panel Device Sessions](device-sessions.md). The total includes all unexpired, unrevoked rows for the enabled account, including rows on other pages. A row alone cannot prove someone is currently online or still holds a valid token.
- Browser names come from self-reported headers. The response omits IP addresses, raw user agents, session IDs and tokens. Last activity can lag by about a minute and can include background requests.
- The connection indicator describes the request to ARTEX 2.0. The server accepts HTTPS directly or through a configured trusted proxy. The sign-in page independently displays the origin that the browser sees. Verify the hostname and use HTTPS for network access.
- Sign Out Session requires the current password and ends only the selected other session. To end this session, sign out through the profile menu.
- Sign Out Other Sessions verifies the current password. It preserves this session and revokes the account's other active server sessions, including those beyond the list. It shares the password-change attempt limiter. A concurrent sign-in after the update may create a new session. The local cache is cleared. A different process may use a cached decision for up to two seconds. Existing requests may finish.
- Tokens issued before session tracking have no row and cannot be individually listed or revoked. Change Password rotates the shared password version and signs everyone out on the current server. In a multi-process installation, verify every replica has taken the new version. Password rotation is a broader incident response action.
- A sign-out timeout leaves the result uncertain. Refresh and verify the list. If credentials may be compromised, contact the deployment owner and follow the incident process.

## Evidence Review

Removing a panel finding now rechecks goals that relied on it in the same transaction. The last valid proof reopens the goal when removed. A second valid proof can keep it met. Review older unsupported goals manually. This change leaves existing approved Assurance Center records and exports intact. Follow [Archive Coverage](task-archive-storage.md#archive-coverage) when evaluating missing evidence.

Displayed and copied finding reports include review guidance ahead of the original Markdown. A zero count means the report has no linked traffic. Missing or malformed counts mean the link state is unknown. A stale flag means the source changed. Positive counts describe linked records only. Reviewers still need to judge whether the evidence supports the conclusion, record dissent and remove sensitive material before sharing. This guidance does not change the underlying finding, score, report text or approval status.

## Audit Coverage

Review [Authorisation and Audit Controls](authorization-audit-review.md). Require evidence that service restrictions are enforced, compare historical denials and link each request to its HTTP response and any confirmed save. A successful response alone cannot demonstrate a committed change. Missing evidence blocks sign-off.

The original panel emits JSON records to standard error with the message `account_access`. Filter for that message and collect each line separately from other application output. Fields include time, action, outcome, the numeric user ID and the number affected. User ID zero means the actor was not attributed. No raw request or submitted identifier is included in these events. The Assurance Center stores separate governance events in PostgreSQL.

| Action | Recorded Outcomes |
| --- | --- |
| login | Successful sign-in, rejected credentials, disabled account |
| logout | Successful server-backed sign-out |
| change_password | Completed change |
| revoke_other_sessions | Success with row count, denied, invalid request, rate limited, unavailable |
| revoke_session | Selected-session revocation, denial or failure. The current session is protected. |

These events do not cover every rejected request, initialization, or unrelated operations. They are best-effort process logs. They are neither a durable audit ledger nor evidence of named-user attribution. Treat historical setup logs and current diagnostic output as sensitive. Restrict log access and apply filtering before forwarding.

## Enterprise Adoption Gates

| Priority | Decision or Control | Evidence to Require |
| --- | --- | --- |
| Before a shared pilot | Named local accounts and separate emergency access | Confirm deprovisioning, revocation across replicas and emergency access drills with distinct identities. |
| Before a shared pilot | Least privilege and data boundaries | Test each local role across every route, workspace, export and stream. Confirm that all replicas enforce the same workspace binding. |
| Before sensitive data | Data handling and human review | Approve capture defaults, storage locations, masking, model destinations and retention. Demonstrate deletion and record reviewer decisions against versioned evidence. |
| Before sensitive data | Audit collection | Verify restricted access, tamper-resistant retention, time synchronization, delivery monitoring and incident alerts with synthetic records. |
| Before production | Recovery and release controls | Rehearse an encrypted restore, agree on downtime and data-loss limits, review dependencies, enforce branch review, verify release provenance and test rollback. |

## Compatibility and Rollback

Managed access uses `assurance_accounts.sql`. Approval snapshots require `engagement_approvals.sql`. Follow [Outstanding Verification](upstream-maintenance.md#outstanding-verification) before sign-off. A previous external binding requires an isolated backup and [planned migration](local-accounts.md). Deploy matched UI and API versions together. A UI pointing to an older API cannot verify the session list or workspace. Follow the [governed recovery procedure](assurance-center.md#recovery-and-acceptance) for an enrolled database. Do not restore old credentials or session rows to undo a sign-out.
