# Assurance Center

## Red Team Workspaces

Open [Red Team Workspaces](red-team-workspaces.md) from the account bar. Named Reviewers author sanitized after-action records. A Publisher who has never edited the record can independently approve it or return it. Publishers can print and download current approved versions. Both roles can read all engagement content, including handovers, in their workspace. Executives, Auditors and Administrators cannot open report content through this API. A signed-in local user can try a fictional in-memory draft without storing it. See [Docker installation](../reporting/README.md) and [troubleshooting](reporting-faq.md).

[Version 2 reports](assessment-review.md) group evidence by service, OSI layer and response. In Joint Debrief, compare All Evidence with Client Evidence before approval. An internal receipt may change the measured interval. Its absence in the client view can leave that interval unverified. Check the full Client Report for sensitive wording.

For an original single-timeline draft, choose Upgrade Draft in Engagement Brief to enable the new controls. Review each record again for publication and link each finding to a service objective. Saving the conversion is permanent.

The overview, source finding checks and aggregate executive download described below are separate from manually authored engagement reports. Both managed review surfaces use the same identity boundary in the integrated application.

## Center Overview

Open `/assurance/` on the same origin as the API. A signed-in local user can preview counts and evidence checks. Without enterprise configuration the original account remains shared. The preview cannot record a decision, read audit history or request an executive download.

## Who Can See What

Each governed installation serves one workspace using a separate application database. The workspace includes all findings in that database, across all company filters. A company selector or URL parameter cannot create a tenant boundary. Use independent application instances, data directories, storage, credentials and backup policies for independent workspaces.

| Entra App Role Suffix | Access |
| --- | --- |
| Reviewer | Read minimized finding records, recommend sign-off or return a record for review. |
| Publisher | Review recommendations and independently approve or return them. This does not publish a report externally. |
| Executive | View and download workspace totals only. |
| Auditor | Read minimized findings, download totals and inspect up to 100 recent audit events. |
| Administrator | Read review and audit data and download totals. Access to the original panel also requires its existing credentials and permissions. An administrator has no review or sign-off authority in the center. |

The API checks each request. Entra access adds a boundary around the existing panel. Only the Administrator role can reach its sign-in, setup and nonpublic APIs in managed mode. Public health and readiness checks return minimal status. The center never accepts a tenant or workspace selector from the browser. The role claim is an exact, case-sensitive value such as `ARTEX.internal-review.Reviewer`. Unknown or multiple roles within the assigned workspace deny access.

## How to Interpret a Finding

1. Open AI Transparency in the shared header to see the sources and limitations for the current page. Response Details identifies the transcript entry. A summary may omit details. No model confidence percentage is inferred from severity, fluency or the number of records.
2. In the restricted finding detail, Evidence Review shows the supplied rationale, contrary observations and linked evidence count. Missing rationale is a gap. The rationale is a recorded statement. It cannot reconstruct model reasoning. The displayed and copied report keep their stale-evidence warning.
3. The Assurance Center exposes a finding number, review stage, severity, checks and fingerprint. Reviewers need independent, approved access to the originals. Compare the referenced version and inspect the evidence before attesting. If the originals cannot be obtained, leave the review open. The center does not grant access to raw evidence.
4. Recommendation requires an active disposition, a current report, at least one linked record, evidence text, a confidence rationale, automated verification and no recorded counterevidence. A conservative rule sends any recorded counterevidence back for human assessment. The checks measure presence and status. They cannot assess truth. Return reasons use fixed categories so free text cannot enter the review log.
5. A different account with the Publisher role must review the evidence independently. The server compares the fingerprint and previous decision ID under a row lock. A change before submission returns HTTP 409. A changed finding or ordered evidence reference invalidates the previous decision when the next snapshot is read. The fingerprint covers the stored finding and binding metadata. It excludes external file contents.
6. Download Summary creates a new JSON snapshot with the workspace, time, counts, scope and interpretation. The review stages add up to the number of current findings. Unlinked records and outdated reports can overlap. Approval records a human judgment about one version. It does not change the original disposition, remedy a finding, block existing panel exports, or authorize any system action.

## Identity Prerequisites

The configuration is opt-in. No tenant, app registration, client credential, workspace enrollment or access assignment is provisioned by this repository. Verify all identifiers with the identity owner. Use a dedicated test database and synthetic records for acceptance.

- Register a single-tenant confidential web client and a separate API in the same Entra tenant. The callback is the configured HTTPS origin followed by `/api/assurance/callback`. The client requests `openid`, `profile` and delegated `api://<api_id>/access_as_user`. Configure the API for v2 access tokens. Define the workspace roles on that API and restrict assignment.
- Publish an authentication context and apply a Conditional Access policy requiring MFA to it. An `acrs` value identifies the context. Only the tenant policy determines its requirements. Verify enforcement, exclusions and sign-in logs with the tenant owner before onboarding anyone. See [Microsoft authentication context guidance](https://learn.microsoft.com/en-us/entra/identity-platform/developer-guide-conditional-access-authentication-context) and [claims validation](https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation).
- Use a fixed HTTPS origin with no trailing slash, path or user information. Preserve Host and Origin. If TLS terminates upstream, restrict the configured trusted proxy list and overwrite forwarded protocol headers at the edge. Route the UI and API together. Cross-origin writes and writes missing Origin are refused except for the protected form-post callback. Test existing non-browser consumers for compatibility.
- Set `ARTEX_ENTERPRISE_CONFIG` to a protected file outside the web root and repository. The following is a shape example. Replace every placeholder. The secret file contains only the client credential and must be readable only by the service identity. Never place the value in this JSON or in source control.

```json
{
  "tenant_id": "<lowercase-tenant-guid>",
  "client_id": "<lowercase-web-client-guid>",
  "api_id": "<lowercase-api-guid>",
  "origin": "https://review.example",
  "workspace": "internal-review",
  "authentication_context": "c5",
  "client_secret_file": "/run/secrets/assurance-client",
  "review_retention_days": 90,
  "audit_retention_days": 365
}
```

The example retention periods are illustrative. Review and audit periods must be between 1 and 3,650 days, with audit retention at least as long as review retention. The workspace is 2 to 40 lowercase letters, numbers or hyphens and starts with a letter. Authentication contexts are c1 through c99.

## Session and Audit Boundaries

The authorization code flow uses PKCE, state, a nonce and a form-post callback. The backend validates token signatures, issuer, audiences, version, tenant, matching object IDs, client, delegated scope, time, context and role. The browser receives an opaque Secure, HttpOnly cookie. The store contains its digest. A session lasts at most 30 minutes and ends earlier if either token expires. Authorization changes in Entra may take until expiry to affect a session. Sign Out ends the application session. It does not sign out of Microsoft. A request already in flight may finish.

Account Security manages the original panel sessions only. Session sign-out and password rotation there do not revoke other users’ assurance sessions. The Entra actor reference is derived from tenant, workspace and object ID. Audit History displays a shortened reference, which is pseudonymous and can still be linked to an individual by an authorized investigator.

The database records successful assurance sign-ins, selected denials, sign-outs, summary and audit reads, exports, decision outcomes and administrator panel write attempts. The last category records requests only. Audit and decision insertion share a transaction. If the audit write fails, a decision cannot commit. Access denials and failed sign-ins are best effort. This is not a complete record of all activity, and database administrators can alter it. Define separate tamper-resistant collection and access monitoring before production.

Expired governance records are excluded from the read model and pruned at startup and hourly in managed mode. The review period also covers engagement content, including handover and AI annotations, measured from the most recent change. Access and export do not renew retention. The audit period covers engagement events. Original evidence, panel downloads, model records, operational logs, third-party services and backups need their own controls. Shortening a retention period can permanently remove governance records. Keep the configuration consistent across replicas.

## Recovery and Acceptance

- Apply the matched API and web changes together. Startup applies the additive `assurance_governance.sql` migration. First managed startup binds the database to the tenant, web client, API and workspace. This is a persistent enrollment decision. Stop older replicas before enrollment. Removing the configuration or changing a bound identifier blocks subsequent startup on that database.
- Test `GET /api/ready` after recovery. In managed mode it checks the binding and access to the review schema and source tables. It does not check Entra availability, edge policy, every write permission or backup freshness. Monitor the retention failure log as well.
- Restore an encrypted backup to a separate isolated environment. Exclude live session data from recovery. Check the binding, decision and audit counts, sign-in with fresh test identities, expiry, a cross-role denial and a changed record. Record measured recovery time and data loss against targets agreed with the service owner.
- In an incident, restrict access at the edge and use the last compatible governed version. An older version without this gate can bypass the binding. Never roll an enrolled database back to unrestricted local access. Rehearse any identity migration or re-enrollment separately.
- Before production, verify real Conditional Access, role removal, session revocation across replicas, non-browser clients, approved access to original evidence, all legacy data flows, load at production scale, external audit retention, encrypted backup recovery and a reviewed emergency access plan.
