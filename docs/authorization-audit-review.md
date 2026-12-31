# Authorisation and Audit Review

Review [Approval History](red-team-workspaces.md#review-an-approved-version) and [Outstanding Verification](upstream-maintenance.md#outstanding-verification). Account aliases and shared administrator evidence support independent review. A published snapshot does not establish the identities of the people who used those accounts.

## Decision

A service restriction must never become permission for an entire host. A rule that cannot be preserved stops the affected policy. A request, an HTTP response and a saved database transaction are three different pieces of evidence.

This updates the [earlier review](https://github.com/slackspac3/ARTEX-2.0/blob/17eea23ce82037c3893d2a5850f6378d4085d6c1/docs/authorization-audit-review.md) of upstream proposals #2598, #2629 and #2586. The changes only restrict permissions. Local accounts and the separate managed Administrator and panel sign-ins remain in place. Signing in does not authorise an engagement.

## Findings and Controls

| Boundary | What ARTEX 2.0 Enforces | What the Reviewer Must Verify |
| --- | --- | --- |
| Service approval | Reject service-qualified inputs to host-wide scope. A target decision cannot add network scope. | Check the signed service and time limits against independent enforcement. The host scope store cannot express a per-port policy. |
| Historical exclusions | Compare active domain block rules before use. Hold the affected policy if the historical meaning cannot be preserved. | Compare original records, reviewed policy and preserved denials on an isolated copy. Check unrecorded provenance separately. |
| Managed panel writes | Correlate the request, observed HTTP response and available database confirmations with one server-issued request ID. | Establish any subsequent effect independently. An accepted request can still have no completed work. |

## Service Restrictions

The [write checks](../db/scope_approval_input.go) inspect the original input before it can lose a service limit. Manual task entries, company changes and task asset registration refuse network entries containing a URL, path, host and port, or bracketed address with a port. A mixed company replacement containing a service entry fails before changing the existing set. A bare IPv6 address or a valid CIDR is a distinct input. Network permission must have an independent written basis.

The panel no longer offers a combined permission checkbox. An older client asking for a combined approval with `allow_egress: true` receives HTTP 422 before either a single decision or any member of a batch is saved. A denial can still be saved. Unknown structured permission fields, duplicate keys and extra JSON documents are rejected. Goal text and a replacement URL cannot authorise a host. A port-bound automated decision cannot promote that permission either.

The [scope read checks](../db/task_scope_egress.go) exclude identifiable historical grants from goal text, target approvals, automatic target promotion and retargeting. They also check surviving company source values for service syntax. They leave history intact. Older records may lack the original input or have an unrelated reason from a previous edit. Prior independent permissions, deleted source records and previously cached decisions require separate review. An upgrade cannot reconstruct a discarded port or instantly revoke an existing connection.

If the brief names a single service, retain the restriction. Never remove the port to make a form accept it. Withhold sign-off until the owner supplies independent proof that the effective service boundary matches the brief. This change does not introduce a new service-specific grant or certify live traffic.

## Historical Exclusions

[Stored rule review](../db/domain_exclusion_review.go) checks active global and task-level domain blocks, including restored rows. Exact, suffix and fuzzy rules must keep their own matching semantics. Comparison includes both existing internationalised domain representations. Stored patterns stay unchanged. The check covers initial policy construction, refreshed policy reads and the asset gate. A conflicting allow cannot clear a review hold.

A message containing `domain exclusion review required` gives counts for single-label, malformed and incompatible entries. It omits the rule text, comments and private identifiers. An older single-label exact or suffix block remains on hold even if its historical matcher still recognises it. A valid fuzzy rule retains its distinct meaning. Disabled records do not become new exclusions.

1. Stop approval of the affected policy and preserve the original records and revision.
2. On an isolated copy, compare the enabled state, matching kind and excluded cases with the last approved policy. Include exact and child names, unrelated names, Unicode and ASCII spellings, and a second database open.
3. If any prior denial becomes uncertain, preserve the hold. Have the policy owner review the original restriction. Never delete, disable or widen an exclusion to clear an error.
4. Retain a before-and-after comparison and independent review reference with the upgrade record. Repeat after a restore.

## Reading Audit History

The authenticated session and trusted request context establish who decided a request. The single and batch decision endpoints reject caller-supplied `decided_by`, `approver` and `approver_addr` fields with HTTP 400 before processing any decision. The request remains pending and its attribution remains unchanged.

Open Assurance Center > Audit History as an Administrator or Auditor. Compare rows with the same Request ID. The managed panel returns the server-issued ID in `X-ARTEX-Audit-ID` after it records a write request. Keep the reference in the internal change record. Do not copy cookies, headers containing credentials, raw messages or full URLs into reports.

| Event | Meaning |
| --- | --- |
| Panel Request | The managed gate persisted `requested` before dispatch. An unavailable request receipt prevents dispatch with HTTP 503. |
| Panel Response | The downstream handler returned a status. Accepted covers 2xx, including 202. Rejected covers 4xx. Failed covers 5xx and response write errors. Cancellation, interruption and unknown responses remain distinct. |
| Database Commit | An instrumented handler independently confirmed a committed database transaction. This can remain true even if the client disconnected. A saved denial is also a committed decision. |
| No Response Shown or No Commit Shown | The matching event is absent from the latest 100 rows. Check the retention window, previous version, coverage and storage health. Treat missing evidence as unresolved. |

A task scope addition writes the confirmation inside its transaction. If that insert fails, both roll back. Where a handler already owns its transaction, separate post-commit confirmation covers task scope removal, saved company changes, scope registrations with new records, destination changes and saved decisions. A mixed batch has no blanket commit confirmation. Read the individual decisions. Other panel writes receive request and response records only. A commit can describe an idempotent transaction. It cannot establish that a network operation, external notification or later background job succeeded.

If the result or post-commit insert fails, the request stays visible and a server log identifies the missing evidence by request ID. Look for `panel result audit unavailable` or `panel commit audit unavailable`. Check the authorised source of record before retrying. Repeating a write blindly could duplicate an already saved change. A process exit can leave only a receipt. Older requests acquire no invented results.

The managed gate records authenticated role denials separately. Anonymous attempts do not provide named attribution. Reads do not create panel write receipts. Local panel account logging and reporting decision history have separate guarantees. See [Audit Coverage](enterprise-readiness.md#audit-coverage) and [Assurance Center](assurance-center.md).

## Review and Handover

1. Keep the authority reference, approved services, expiry, exclusions and approver in the [Engagement Brief](red-team-workspaces.md#complete-a-managed-report).
2. Require an independent reviewer to check the effective policy, including prior permissions, before sign-off.
3. In Shift Handover, record the request ID, decision, any confirmed save, independent outcome evidence and outstanding questions. Keep sensitive details internal.
4. If a request shows HTTP 202 without a commit, record acceptance only. If a commit appears alongside a failed response, verify the stored state before retrying. Publish only reviewed observations.

## Verification Limits

[Automated checks](reporting-verification.md#evidence-and-governance-checks) use fictional records, isolated PostgreSQL and simulated handlers. They cover policy comparisons, upgrade and reopen, failed writes, correlation, cancellation, interruption, privacy and presentation. Customer backups, historical records with missing provenance, service enforcement on live networks, physical OT systems, third-party outcomes and tamper-resistant external log storage require independent evidence.
