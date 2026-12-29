# ARTEX 2.0 Enterprise Readiness

[Reporting Installation](../reporting/README.md) · [Six Workspaces](red-team-workspaces.md) · [Verification](reporting-verification.md) · [FAQ](reporting-faq.md)

For reporting acceptance, validate role separation, retention, stale-record conflicts and the client export boundary with fictional records. Verify a real tenant sign-in, HTTPS proxy and recovery drill in your own environment before admitting client data.

In the [version 2 review](assessment-review.md), use the fictional Harbor Relay exercise to compare internal and client timelines. Verify that a withheld receipt stays out of the client appendix and that simulated OT evidence cannot confirm physical impact. Require a comparable scope and new client-visible evidence before accepting a verified retest closure. Record the human reviewer’s decision.

This fork is a candidate for internal evaluation. The original panel uses a shared ARTEX account. Its numeric ID cannot identify an individual. The optional [Assurance Center](assurance-center.md) adds named Entra access, a workspace boundary, independent review and aggregate reporting. In managed mode, the original panel also requires an Entra Administrator role. Keep real client data out of a pilot until identity, isolation, audit and retention requirements are verified.

## Account Security

Open the profile menu and select Account Security. The first row represents the session used to load the view. The remaining rows cover the same account only, ordered by recent activity. Times are displayed in the browser's local time zone. Refresh before relying on a snapshot.

- A signed token and an active database session are required. The server rechecks the current row when reading the list. Invalid sessions receive 401, unmanageable legacy tokens receive 403 and an unavailable store returns a service error.
- Only the current row and up to 19 others are shown. The total includes all unexpired, unrevoked rows for the enabled account, including rows beyond that limit. A row alone cannot prove someone is currently online or still holds a valid token.
- Browser names come from self-reported headers. The response omits IP addresses, raw user agents, session IDs and tokens. Last activity can lag by about a minute and can include background requests.
- The connection indicator describes the request to ARTEX. The server accepts HTTPS directly or through a configured trusted proxy. The sign-in page independently displays the origin that the browser sees. Verify the hostname and use HTTPS for network access.
- Sign Out Other Sessions verifies the current password. It preserves this session and revokes the account's other active server sessions, including those beyond the list. It shares the password-change attempt limiter. A concurrent sign-in after the update may create a new session. The local cache is cleared. A different process may use a cached decision for up to two seconds. Existing requests may finish.
- Tokens issued before session tracking have no row and cannot be individually listed or revoked. Change Password rotates the shared password version and signs everyone out on the current server. In a multi-process installation, verify every replica has taken the new version. Password rotation is a broader incident response action.
- A sign-out timeout leaves the result uncertain. Refresh and verify the list. If credentials may be compromised, contact the deployment owner and follow the incident process.

## Evidence Review

Displayed and copied finding reports include review guidance ahead of the original Markdown. A zero count means the report has no linked traffic. Missing or malformed counts mean the link state is unknown. A stale flag means the source changed. Positive counts describe linked records only. Reviewers still need to judge whether the evidence supports the conclusion, record dissent and remove sensitive material before sharing. This guidance does not change the underlying finding, score, report text or approval status.

## Audit Coverage

The original panel emits JSON records to standard error with the message `account_access`. Filter for that message and collect each line separately from other application output. Fields include time, action, outcome, the numeric user ID and the number affected. User ID zero means the actor was not attributed. No raw request or submitted identifier is included in these events. The Assurance Center stores separate governance events in PostgreSQL.

| Action | Recorded Outcomes |
| --- | --- |
| login | Successful sign-in, rejected credentials, disabled account |
| logout | Successful server-backed sign-out |
| change_password | Completed change |
| revoke_other_sessions | Success with row count, denied, invalid request, rate limited, unavailable |

These events do not cover every rejected request, initialization, or unrelated operations. They are best-effort process logs. They are neither a durable audit ledger nor evidence of named-user attribution. Other application output can include sensitive bootstrap material. Restrict log access and apply filtering before forwarding.

## Enterprise Adoption Gates

| Priority | Decision or Control | Evidence to Require |
| --- | --- | --- |
| Before a shared pilot | Named identity, SSO and MFA, separate emergency access | Confirm deprovisioning, revocation across replicas and emergency access drills with distinct identities. |
| Before a shared pilot | Least privilege and data boundaries | Test each Entra role across every route, workspace, export and stream. Confirm that all replicas enforce the same workspace binding. |
| Before sensitive data | Data handling and human review | Approve capture defaults, storage locations, masking, model destinations and retention. Demonstrate deletion and record reviewer decisions against versioned evidence. |
| Before sensitive data | Audit collection | Verify restricted access, tamper-resistant retention, time synchronization, delivery monitoring and incident alerts with synthetic records. |
| Before production | Recovery and release controls | Rehearse an encrypted restore, agree on downtime and data-loss limits, review dependencies, enforce branch review, verify release provenance and test rollback. |

## Compatibility and Rollback

The review API adds an additive schema migration and Go dependencies for identity verification. Deploy matched UI and API versions together. A UI pointing to an older API cannot verify the session list or workspace. Follow the [governed recovery procedure](assurance-center.md#recovery-and-acceptance) for an enrolled database. Do not restore old credentials or session rows to undo a sign-out.
