# Assurance Center

For report work, see [Draft Recovery](red-team-workspaces.md#protect-an-unsaved-draft) and [Approval History](red-team-workspaces.md#review-an-approved-version). Shared Administration requires an independent account check. Managed browser extension capture is unavailable.

The performance check measures two authenticated data routes with four local clients. It excludes browser rendering and sustained load. Review the [verification boundaries](reporting-verification.md#coverage-and-limitations) before using the timings.

The [browser checks](reporting-verification.md#browser-and-account-checks) use synthetic review records to verify navigation and the executive download boundary. Inspect the current revision and permission scope before sharing a real export.

## Red Team Workspaces

In ARTEX 2.0, open [Red Team Workspaces](red-team-workspaces.md) from the account bar. Named Reviewers author sanitized after-action records. A Publisher who has never edited the record can independently approve it or return it. Publishers can print and download current approved versions. Both roles can read all engagement content, including handovers, in their workspace. Executives, Auditors and Administrators cannot open report content through this API. A signed-in local user can try a fictional in-memory draft without storing it. See [Integrated Reporting](../reporting/README.md#integrated-workspaces) and [troubleshooting](reporting-faq.md).

[Version 2 reports](assessment-review.md) group evidence by service, OSI layer and response. In Joint Debrief, compare All Evidence with Client Evidence before approval. An internal receipt may change the measured interval. Its absence in the client view can leave that interval unverified. Check the full Client Report for sensitive wording.

For an original single-timeline draft, choose Upgrade Draft in Engagement Brief to enable the new controls. Review each record again for publication and link each finding to a service objective. Saving the conversion is permanent.

For account setup, see [Manual Accounts](#manual-accounts), [Manage Accounts](#manage-accounts) and the [account transition guide](local-accounts.md). The original panel and managed reporting have separate sign-in and session controls.

The overview, source finding checks and aggregate executive download described below are separate from manually authored engagement reports. Both managed review surfaces use the same identity boundary in the integrated application.

## Center Overview

Open `/assurance/` on the same origin as the API. A signed-in local user can preview counts and evidence checks. Without managed account configuration the original account remains shared. The preview cannot record a decision, read audit history or request an executive download.

## Who Can See What

Each governed installation serves one workspace using a separate application database. The workspace includes all findings in that database, across all company filters. A company selector or URL parameter cannot isolate data. Use independent application instances, data directories, storage, credentials and backup policies for independent workspaces.

| Account Role | Integrated Assurance Center Access |
| --- | --- |
| Reviewer | Read minimized finding records, recommend sign-off or return a record for review. |
| Publisher | Review recommendations and independently approve or return them. This does not publish a report externally. |
| Executive | View and download workspace totals only. |
| Auditor | Read minimized findings, download totals and inspect up to 100 recent audit events. |
| Administrator | Read review and audit data and download totals. Access to the original panel also requires its existing credentials and permissions. Manage local accounts. An Administrator cannot sign off or open engagement reports. |

The API checks each request against the server's assigned workspace and the signed-in account's role. Use one account per person. Keep publishing independent from authorship. Assigning a new role to an existing account does not remove its earlier contributions.

In managed integrated mode, only a signed-in Administrator can reach the original panel’s sign-in, setup and nonpublic APIs. Panel credentials are still required. Public health and readiness checks return minimal status.

## How to Interpret a Finding

1. Open AI Transparency in the shared header to see the sources and limitations for the current page. Response Details identifies the transcript entry. A summary may omit details. No model confidence percentage is inferred from severity, fluency or the number of records.
2. In the restricted finding detail, Evidence Review shows the supplied rationale, contrary observations and linked evidence count. Missing rationale is a gap. The rationale is a recorded statement. It cannot reconstruct model reasoning. The displayed and copied report keep their stale-evidence warning.
3. The Assurance Center exposes a finding number, review stage, severity, checks and fingerprint. Reviewers need independent, approved access to the originals. Compare the referenced version and inspect the evidence before attesting. If the originals cannot be obtained, leave the review open. The center does not grant access to raw evidence.
4. Recommendation requires an active disposition, a current report, at least one linked record, evidence text, a confidence rationale, automated verification and no recorded counterevidence. A conservative rule sends any recorded counterevidence back for human assessment. The checks measure presence and status. They cannot assess truth. Return reasons use fixed categories so free text cannot enter the review log.
5. A different account with the Publisher role must review the evidence independently. The server compares the fingerprint and previous decision ID under a row lock. A change before submission returns HTTP 409. A changed finding or ordered evidence reference invalidates the previous decision when the next snapshot is read. The fingerprint covers the stored finding and binding metadata. It excludes external file contents.
6. Download Summary saves `ARTEX-2.0-<workspace>-<date>.json`. The ARTEX 2.0 executive summary includes the workspace, time, counts, scope and interpretation. The review stages add up to the number of current findings. Unlinked records and outdated reports can overlap. Approval records a human judgment about one version. It does not change the original disposition, remedy a finding, block existing panel exports, or authorize any system action.

## Manual Accounts

For the integrated center, set `ARTEX_ENTERPRISE_CONFIG` to the absolute path of a protected JSON file on the application host or inside its container. The variable name is retained for compatibility. Authentication is local. There is no registration page or connection to a directory.

Use an isolated database for initial acceptance. A database previously bound to an external identity service requires a verified backup and a separate [planned transition](local-accounts.md). Do not change its binding or reuse its volume for a fresh installation.

Keep configuration and credentials outside the checkout and web root. Only the service identity and designated administrators should be able to read them. Replace the example origin and workspace. The bootstrap path must be visible to the application process.

```json
{
  "origin": "https://review.example",
  "workspace": "internal-review",
  "bootstrap_verifier_file": "/run/secrets/bootstrap_verifier",
  "review_retention_days": 90,
  "audit_retention_days": 365
}
```

- Set the exact HTTPS origin, including any nonstandard port. Omit user information, path and trailing slash. Serve the UI and API together. Preserve Host and Origin, overwrite forwarded protocol headers at the trusted edge and restrict access to the upstream listener.
- Use a workspace name of 2 to 40 lowercase letters, digits or hyphens, beginning with a letter. Set both retention periods between 1 and 3,650 days. Audit retention must cover at least the review period.
- For first use, generate a workspace-specific verifier. From a source checkout, run `go run ./cmd/reporting -setup-admin /private/bootstrap_verifier -workspace internal-review` in a private terminal. Set the path to the mounted verifier file as seen by the integrated service. Keep the code out of logs, tickets and source control.
- A password needs at least 15 Unicode characters and at most 72 UTF-8 bytes. Multibyte characters use more than one byte. Control characters and all-whitespace passwords are invalid.

## Manage Accounts

1. On first startup, open the managed HTTPS origin. Enter the one-hour Setup Code and choose a permanent password for `admin` on Set Up Administrator.
2. Repeat it in Confirm New Password and select Set Up Administrator. After verifying sign-in, empty the verifier file and keep it mounted. Replacing its contents cannot reset an existing account.
3. In Manage Accounts, choose Create Account. Supply Username, Role, Temporary Password and Confirm Temporary Password. Choose Create Account to save. Usernames are normalized to lowercase. Use 3 to 64 ASCII letters, digits, dots, underscores or hyphens, starting with a letter.
4. Create a Reviewer and a separate Publisher. Deliver each temporary password privately. Both people must choose a personal password at first sign-in. Create a second Administrator for account recovery, controlled by another authorized person.
5. Test the [report approval workflow](reporting-verification.md#acceptance-checklist) with fictional records. The Administrator can manage users but cannot author or approve reports.

Select Manage for the relevant username and choose an Action. Confirm the username and intended change before submitting. Administrators cannot administer their own accounts through this list.

| Action | Effect |
| --- | --- |
| Reset Password | Assign a fresh temporary password, lift a sign-in pause and require the person to change the password at next sign-in. |
| Change Role | Assign one role. Prior authorship and audit references stay with the account. |
| Disable Account | Prevent sign-in while keeping the account and its history. There is no hard-delete action. |
| Enable Account | Restore sign-in eligibility. A previously required password change still applies. |
| Revoke Sessions | End current sessions without assigning a new password. A user with valid credentials can sign in again. |

Account changes invalidate the affected user's active sessions. For a personal password change, choose Change Password, enter Current Password, New Password and Confirm New Password, then choose Save Password. Sign in again. Use Sign Out when leaving a shared device.

## Session and Audit Boundaries

Review [authorisation evidence](authorization-audit-review.md) before inferring outcomes. The separate [AI Governance pilots](ai-governance.md) read aggregate panel metadata. A reporting role alone cannot use these pilots or change retention, billing or access rules.

For an individual panel sign-out, follow [Panel Device Sessions](device-sessions.md). Reading [model timing samples](model-telemetry.md) in a managed workspace requires both the panel sign-in and an Administrator session. These measurements describe response timing and carry no decision about a finding’s accuracy.

A reporting authentication failure leaves the panel credential alone. When changing companies, wait for the new view to load before reviewing counts or selections. Use [Panel Password Recovery](local-accounts.md#panel-password-recovery) only for the separate panel account. A workspace account is reset in Manage Accounts.

Managed sessions use Secure, HttpOnly cookies and last at most 30 minutes. Repeated failures trigger a [progressive delay](local-accounts.md#managed-sign-in-availability) for that client. A disabled account still requires an Administrator to enable it. A request already in flight may finish. For recovery, see [Sign-In and Account Problems](reporting-faq.md#sign-in-and-account-problems).

Account Security manages original panel sessions only. Changing that password does not revoke managed reporting sessions. Account and audit references can identify individuals to an authorized investigator. Protect those records and restrict access to database backups.

The database records successful assurance sign-ins, selected denials, sign-outs, summary and audit reads, exports and decision outcomes. A reporting decision requires its audit insert in the same transaction. Access denials and failed sign-ins are best effort. Database administrators can alter stored data. Define separate tamper-resistant collection and access monitoring before production.

Open Audit History and match the Request ID across Panel Request, Panel Response and Database Commit rows. A missing result stays unresolved. The latest 100 events may split a group. See [Reading Audit History](authorization-audit-review.md#reading-audit-history) for partial batches, commit coverage and storage failures.

Expired governance records are excluded from the read model and pruned at startup and hourly in managed mode. The review period also covers engagement content, including handover and AI annotations, measured from the most recent change. Access and export do not renew retention. The audit period covers engagement events. Original evidence, panel downloads, model records, operational logs, third-party services and backups need their own controls. Shortening a retention period can permanently remove governance records. Keep the configuration consistent across replicas.

## Recovery and Acceptance

- Deploy the matched API and UI together. The integrated migration set includes `assurance_governance.sql`, `engagement_reports.sql` and `assurance_accounts.sql`. Stop older replicas before changing versions. Keep the workspace binding and configuration consistent across all replicas.
- Test `GET /api/ready` after integrated recovery. Readiness cannot establish end-to-end sign-in, proxy policy, backup freshness or every write permission.
- Restore an encrypted backup to a separate isolated environment. Exclude live sessions. Verify account status, the workspace binding, record counts, independent approval, denied actions, audit entries and retention. Check for users disabled after the backup and credentials changed since it was made before reopening access.
- For an earlier external binding, follow the [account transition guide](local-accounts.md). Keep the original installation isolated and intact. Do not clear binding rows, reuse another workspace or point a legacy service at an upgraded database.
- Rehearse emergency access, session revocation across replicas and recovery of a locked account with the second Administrator. Record recovery time and data loss against the service owner's targets. Review the [enterprise readiness checklist](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/enterprise-readiness.md) before accepting client data.
