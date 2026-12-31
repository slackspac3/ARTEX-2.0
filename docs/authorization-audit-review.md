# Authorisation and Audit Review

## Decision

Keep panel permissions unchanged. A reporting Administrator session opens the managed panel gate. The panel still authenticates the request. Neither sign-in grants permission to carry out an engagement. Keep the written authority, service restrictions, expiry and accountable approver with the engagement. No new ports, routes, approval defaults or directory integrations were added.

This review covers upstream proposals #2598, #2629 and #2586 against the [reviewed fork](https://github.com/slackspac3/ARTEX-2.0/commit/9deb6636c12f38160535f0474f742ffb47f61234). It uses source inspection and disposable fixtures. A live network, external organisation and operational technology environment were outside the review.

## Findings and Controls

| Priority | Question | Evidence and Decision |
| --- | --- | --- |
| High | Does an approval enforce the specific service in the brief? | The [scope projection](../db/task_scope_egress.go) represents host, domain and network entries. It does not establish per-port enforcement. A human-readable service limit in a report cannot narrow that grant. Withhold sign-off for a service-restricted engagement until the owner verifies an independent restriction or obtains proof of matching enforcement. |
| High | Will older exclusions still apply? | [Stored rule handling](../db/asset_intercept_match.go) and [policy evaluation](../sandbox/policy.go) are separate. The fixtures check selected rule forms and rejection of invalid data. They do not prove that every historical single-label rule has the same meaning after migration. Preserve explicit denials. Escalate any difference before the upgrade is approved. |
| High | Does an audit event prove an action succeeded? | The [managed gate](../internal/assurance/http.go) records `panel_write` with outcome `requested` before dispatch. It cannot distinguish downstream rejection from acceptance. Use an independent result record. Neither an HTTP success nor a request alone proves an operational outcome. |

## What the Tests Establish

The [managed gate test](../internal/assurance/panel_audit_test.go) uses real local accounts and a disposable PostgreSQL database with a synthetic downstream handler. No traffic leaves the fixture.

| Scenario | Expected Observation |
| --- | --- |
| Missing reporting session or Reviewer requesting a panel write | No dispatch. An authenticated Reviewer produces a denial. The same gate blocks a Reviewer from reading the AI Governance endpoint. Anonymous attempts do not provide a named audit record. |
| Administrator write rejected downstream with HTTP 403 | One request receipt. No completion is inferred. |
| Administrator write accepted downstream with HTTP 202 | The same receipt type. Acceptance does not imply completion. |
| Administrator read | No write receipt. |
| Audit insert refused | HTTP 503 and no further dispatch. |
| Synthetic confidential input | No body or query marker in the receipt. |

The [scope tests](../db/task_scope_egress_test.go) check that unapproved and automatically expanded records do not create grants. [Stored rule tests](../server/sandbox_deny_test.go) check selected restrictions and malformed rules. These tests do not certify live network enforcement. The reporting decision and publication fixtures separately require an audit write in the same transaction. The original panel’s account activity log is best effort. Review [Audit Coverage](enterprise-readiness.md#audit-coverage) for that distinction.

## Review and Handover

1. The engagement owner records the signed authority reference, approved service, time window and explicit exclusions in the [Engagement Brief](red-team-workspaces.md#complete-a-managed-report). Assign a reviewer independent of the author.
2. The administrator compares an isolated copy of the current and proposed policy. Include narrow service limits, expired grants, previously denied cases and a restore of older records. Quarantine any unexpected allowance. Missing evidence is unresolved.
3. The reviewer records request, decision, observed outcome and evidence reference separately. A request without a corresponding result stays unverified. Preserve contradictory evidence and [archive omissions](task-archive-storage.md#archive-coverage).
4. In Shift Handover, identify the owner, next review time and unresolved restrictions. In Client Report, include only reviewed, publishable observations. Keep credentials, message content, complete URLs and raw headers out of audit notes.

For example, an administrator sees a request receipt at 14:10 and a downstream refusal at 14:11. Record the result as denied, with both event references. If only the receipt exists, record the outcome as unknown.

## Residual Work

A future policy change requires a migration comparison for legacy rules, evidence of per-service enforcement and a privacy-reviewed link between requests, decisions and final outcomes. The review introduced no runtime enforcement changes. A green workflow cannot close those gaps.
