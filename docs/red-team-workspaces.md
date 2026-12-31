# Red Team Workspaces

## Protect an Unsaved Draft

A managed session lasts up to 30 minutes. Session Ending Soon appears five minutes before expiry. Choose Save Before Timeout while the record is still editable. Check for confirmation. If your session ends with unsaved Reviewer changes, Draft Locked hides the report and offers Resume Draft. Sign in within five minutes using the same account ID, username, workspace and Reviewer role. Verify the current revision and save explicitly. A changed account or conflicting revision cannot silently replace another person’s work.

The tab retains unsaved text in memory only. Discard Draft, closing or reloading the tab, the end of the grace period or a browser restart loses the unsaved copy. The server session is never extended by the warning. A missed response may hide a successful save. Check the saved revision before retrying.

Persian text and compound emoji retain their joiners. If validation identifies a field, shorten its text or remove unsupported controls such as directional overrides. A joiner on its own cannot satisfy a required field. Keep original evidence outside the report editor.

## Review an Approved Version

Open Client Report and select Approval History. Reviewers and Publishers can compare revision, approval time, reviewer and publisher aliases, the SHA-256 digest and administration status. Eligible Publishers can open View Revision and return with Back to Approval History. Archived Report is read-only. Only the current approved revision supports client export.

Each approval stores the public client JSON in the approval transaction. Its digest covers the compact server JSON, not the printed PDF or a re-indented download. Private notes and AI drafts remain outside that copy. Reopening withdraws current export authority and keeps the previous snapshot until its own review retention expires. A contributor cannot later approve, export or open an archived body by switching to Publisher.

Check Account Oversight before signing. Shared Administration means the retained records identify an Administrator who created, reset or managed roles for both accounts. Ask a separate custodian to verify the identities and record the review. Missing records leave independence unknown. Different accounts or administrator aliases cannot prove that different people acted. Do not approve if independence is in doubt.

The migration can preserve the currently approved legacy report when accessed. Missing historical attribution stays unknown. It cannot restore an earlier overwritten report. Protect backup copies and retain any signed client records required beyond application retention.

The [browser checks](reporting-verification.md#browser-and-account-checks) cover navigation across six workspaces and a technical appendix using synthetic records. Review client-facing content and assistive technology behavior separately.

Use the six ARTEX 2.0 workspaces to turn the records of a completed exercise into a reviewable client report. Start with what the team can demonstrate. Keep assumptions, open questions and private commentary separate from the claim the client will read.

[Integrated Reporting](../reporting/README.md) · [FAQ and Troubleshooting](reporting-faq.md) · [Local Accounts](local-accounts.md) · [Manage Accounts](assurance-center.md#manage-accounts) · [Verification Guide](reporting-verification.md)

The [reporting test fixture](reporting-verification.md#reporting-test-fixture) walks through a returned draft, a new revision, independent approval and export after restart. Use the [coverage table](reporting-verification.md#coverage-and-limitations) to distinguish automated checks from on-site acceptance.

## Choose a Starting Point

| Situation | Start Here | What Persists |
| --- | --- | --- |
| Exploring the workflow | Sign in locally and open Assurance Center → Red Team Workspaces | Edits live in the current page. Reloading discards them. |
| Reviewing a completed exercise | In the integrated app, open `/assurance/engagements/` with the Reviewer role. | Save Draft writes a versioned record to the workspace database. |
| Checking someone else’s submission | Sign in as a Publisher, open the engagement and inspect every finding | Decisions and report changes update the revision. Audit entries contain record numbers and outcomes. |

For managed reporting, an Administrator first creates distinct local accounts for the Reviewer and Publisher. At first sign-in and after a password reset, choose a personal password. The Administrator does not have engagement access. Use Change Password for a personal password change and Sign Out before handing over a device.

The reporting workspace has no execution controls, model service, file uploads or automated import from the panel. Enter approved summaries. Keep unredacted originals in a separately authorized evidence store. A source label is a reference, not a copy of the original.

## Walk Through the Example

Choose Load Example for Project Kestrel. For a second scenario spanning all seven OSI layers, select Infrastructure & OT Example and follow the [Harbor Relay walkthrough](assessment-review.md#start-with-harbor-relay).

1. In Local Preview, open Red Team Log. Select E-02 and compare the simulated release with the two-person rule in E-01.
2. Open Finding Review. Compare Original AI Draft with Observed Result. The draft claims real money moved. The record establishes only a simulated release. The reviewer explains why the wording changed.
3. In Joint Debrief, check the alert at 09:02 UTC. The analyst acknowledged it at 09:08, six minutes later. Notification at 09:21 took 19 minutes, four minutes over the example target. Closure is unverified.
4. Remove E-05 in Red Team Log and check Joint Debrief again. The missing notification receipt makes the result unverified. The exercise end time cannot establish alert closure.
5. Open Client Report and switch between Executive Brief and Technical Appendix. Load Example restores the fictional record. Choose New Engagement to try a blank draft.

## Complete a Managed Report

In Shift Handover, record [archive omissions](task-archive-storage.md#archive-coverage) and identify any missing result evidence. Keep the Request ID, Panel Response, any Database Commit and independently observed outcome separate. Do not include internal audit references in client material. See the [authorisation checklist](authorization-audit-review.md#review-and-handover). If the last proof supporting a panel goal has been removed, review the reopened goal and any previously approved narrative separately.

### 1. Engagement Brief

For a new record, open Service Coverage and add at least one objective with a service, owner, evidence basis and OSI layer. Add evidence in Red Team Log, then return here to link it. OT and Facilities profiles also open OT Exercise Review. Record process continuity and safety separately. Read [Service Coverage](assessment-review.md#service-coverage) for the counting and evidence rules.

The Reviewer selects New Engagement. Record the name, primary objective, scope, exclusions and observed objective outcome. Include the authority reference and a safety record for internal review. Set the agreed acknowledgment and notification targets in minutes. Defaults are example values. Check them against the signed brief.

Save a draft as soon as it has a name. Save again after changes. The app does not autosave. If a peer changes the record, a stale save is refused. Compare unsaved edits with the other reviewer before using Reload Record.

### 2. Red Team Log

Use Add Response for each alert timeline. Use Add Record to enter a past UTC timestamp to the minute, source team, record type, source alias and a short client-safe observation. Use Observation for general entries. Select at most one each of Alert Created, Acknowledged, Duty Lead Notified and Alert Closed per response. Record uncertainty in minutes for each clock.

New records start internal. Use Include in Client Report in Evidence Review to publish a record. Selected records appear even if uncited. Original single-timeline reports retain the previous behavior of releasing all observations until upgraded. Remove names, credentials and raw data before entry. Editing visible fields requires publication review again. Removing a record also drops its links from findings, objectives and retests.

### 3. Shift Handover

The note is optional. Supply both Incoming Role and Open Questions and Ownership, or leave both empty. Save Draft. A different Reviewer or Publisher opens the saved engagement, reads the outstanding questions and selects Accept Handover. The author then reloads the saved record. Every subsequent draft save clears acceptance.

Incoming Role describes responsibility. It does not restrict readership or send a message. All Reviewers and Publishers in this workspace can read the note. Acceptance acknowledges receipt only.

### 4. Finding Review

In version 2, link a service objective and choose supporting and contrary records separately. At least one supporting record must be publishable. Inspect the [six review checks](assessment-review.md#finding-quality-review) and record Reviewer Disposition if AI assisted the draft. Use [Remediation and Retest](assessment-review.md#remediation-and-retest) to compare the scope and evidence with a previous approved result.

For each finding, enter a title, observed result, potential impact, evidence limits, follow-up owner, due date and retest criteria. Cite at least one record. Inspect the cited originals under the approved access process before attesting.

If AI assisted the original wording, record its source, sanitized draft and the reviewer’s explanation. Include material contrary observations. Complete all three fields together. The comparison shows whether the proposed wording differs from the draft and lists linked evidence. It cannot infer hidden reasoning, prove a statement or assign a confidence score. A human remains responsible for the claim.

### 5. Joint Debrief

Switch between All Evidence and Client Evidence. The latter recalculates each timeline from client-visible records only. An interval crossing a target remains Unverified. [Response Timelines](assessment-review.md#response-timelines) explains the arithmetic.

Compare red team, SOC and control team observations side by side with the response times. Review missing timestamps with the evidence owner. The clock starts at alert creation for both targets. An interval equal to the target is within target. A missing endpoint yields Unverified. Timing alone cannot establish the cause of a delay.

### 6. Client Report

Read both sections before sign-off. Return to Finding Review. The last Reviewer to save the draft checks the attestation and chooses Submit for Peer Review. A Publisher who has never saved content on this engagement inspects the same revision, then chooses Approve Report or Return to Author with a reason. Approval covers the full engagement, including every finding.

After approval, the Publisher opens Client Report. Print Full Report prepares both sections together. Choose a PDF destination in the browser to save a PDF. Download JSON saves a structured copy named `ARTEX-2.0-Report-<id>-r<revision>.json`. Both requests recheck the approved revision on the server. The app does not send the report to anyone. A Reviewer can use Reopen Draft to withdraw approval for future exports. Existing downloads must be handled separately.

| Included in Client Output | Kept Internal |
| --- | --- |
| Engagement name, scope, objective, outcome and response targets | Authority reference, safety record, handover and incoming role |
| Released event IDs, timestamps, team categories, types, labels, summaries, clock uncertainty and response names | Withheld records, notes, corroboration, custodian, identities, account identifiers and return reasons |
| Service objectives, OSI layers, outcomes, operations owner, continuity, safety and approval reference | Stop authority and private citations |
| Retest comparison, baseline, rationale and published follow-up citations | Contrary evidence links and AI disposition |
| Finding text, potential impact, limitations, citations, owners, dates and retest criteria | Recorded AI draft, attribution and reviewer explanation |
| Approved revision and approval time | Audit history and session information |

The JSON file contains the reviewed timestamps and targets. The printable report also calculates intervals from those values. Export controls cover the application’s export functions. Anyone who can read internal content could still copy it manually.

## Limits and Retention

Use [Finding Attribution](vulnerability-traffic-evidence.md#finding-attribution) to distinguish a stable parent from new evidence. For signed archives, record the trusted key source and [verification outcome](vulnerability-traffic-evidence.md#detached-signatures) separately from the reviewer’s conclusion. A signature never replaces independent approval.

- Each engagement supports up to 100 records, 30 findings, 30 responses and 30 service objectives. A single write is limited to 2 MiB. Use up to 120 characters for short fields and 1,600 for long fields.
- A workspace is the access boundary. A different engagement name provides no additional isolation. Use independent instances and databases where the readers differ.
- The current record replaces the previous draft. The revision counter and audit history do not provide full text version recovery. Back up the database separately.
- Managed retention runs from the most recent save, handover acceptance or review transition. Viewing or exporting a report does not renew it. Expired records are excluded immediately and pruned on startup and hourly. Downloaded files and backups have separate retention requirements.
