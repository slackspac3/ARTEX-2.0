# Red Team Workspaces

Use the six workspaces to turn the records of a completed exercise into a reviewable client report. Start with what the team can demonstrate. Keep assumptions, open questions and private commentary separate from the claim the client will read.

[Installation Options](../reporting/README.md) · [FAQ and Troubleshooting](reporting-faq.md) · [Identity Setup](assurance-center.md#identity-prerequisites) · [Verification Guide](reporting-verification.md)

## Choose a Starting Point

| Situation | Start Here | What Persists |
| --- | --- | --- |
| Exploring the workflow | Run the [Docker preview](../reporting/README.md#quick-preview), or sign in locally and open Assurance Center → Red Team Workspaces | Edits live in the current page. Reloading discards them. |
| Reviewing a completed exercise | In the integrated app, open `/assurance/engagements/` with the Reviewer role. In standalone managed mode, open the configured HTTPS origin. | Save Draft writes a versioned record to the workspace database. |
| Checking someone else’s submission | Sign in as a Publisher, open the engagement and inspect every finding | Decisions and report changes update the revision. Audit entries contain record numbers and outcomes. |

The reporting workspace has no execution controls, model service, file uploads or automated import from the panel. Enter approved summaries. Keep unredacted originals in a separately authorized evidence store. A source label is a reference, not a copy of the original.

## Walk Through the Example

1. In Local Preview, open Red Team Log. Select E-02 and compare the simulated release with the two-person rule in E-01.
2. Open Finding Review. Compare Original AI Draft with Observed Result. The draft claims real money moved. The record establishes only a simulated release. The reviewer explains why the wording changed.
3. In Joint Debrief, check the alert at 09:02 UTC. The analyst acknowledged it at 09:08, six minutes later. Notification at 09:21 took 19 minutes, four minutes over the example target. Closure is unverified.
4. Remove E-05 in Red Team Log and check Joint Debrief again. The missing notification receipt makes the result unverified. The exercise end time cannot establish alert closure.
5. Open Client Report and switch between Executive Brief and Technical Appendix. Load Example restores the fictional record. Choose New Engagement to try a blank draft.

## Complete a Managed Report

### 1. Engagement Brief

The Reviewer selects New Engagement. Record the name, primary objective, scope, exclusions and observed objective outcome. Include the authority reference and a safety record for internal review. Set the agreed acknowledgment and notification targets in minutes. Defaults are example values. Check them against the signed brief.

Save a draft as soon as it has a name. Save again after changes. The app does not autosave. If a peer changes the record, a stale save is refused. Compare unsaved edits with the other reviewer before using Reload Record.

### 2. Red Team Log

Use Add Record to enter a past UTC timestamp to the minute, source team, record type, source label and a short client-safe observation. Use Observation for general entries. For a single response timeline, select at most one each of Alert Created, Acknowledged, Duty Lead Notified and Alert Closed. Use a separate engagement for another alert timeline.

Source labels and observations appear in the appendix even when no finding cites them. Remove names, credentials, personal details and raw data before entering them. Changing a timestamp reorders the timeline without changing its reference. Removing a record removes its finding links.

### 3. Shift Handover

The note is optional. Supply both Incoming Role and Open Questions and Ownership, or leave both empty. Save Draft. A different Reviewer or Publisher opens the saved engagement, reads the outstanding questions and selects Accept Handover. The author then reloads the saved record. Every subsequent draft save clears acceptance.

Incoming Role describes responsibility. It does not restrict readership or send a message. All Reviewers and Publishers in this workspace can read the note. Acceptance acknowledges receipt only.

### 4. Finding Review

For each finding, enter a title, observed result, potential impact, evidence limits, follow-up owner, due date and retest criteria. Cite at least one record. Inspect the cited originals under the approved access process before attesting.

If AI assisted the original wording, record its source, sanitized draft and the reviewer’s explanation. Include material contrary observations. Complete all three fields together. The comparison shows whether the proposed wording differs from the draft and lists linked evidence. It cannot infer hidden reasoning, prove a statement or assign a confidence score. A human remains responsible for the claim.

### 5. Joint Debrief

Compare red team, SOC and control team observations side by side with the response times. Review missing timestamps with the evidence owner. The clock starts at alert creation for both targets. An interval equal to the target is within target. A missing endpoint yields Unverified. Timing alone cannot establish the cause of a delay.

### 6. Client Report

Read both sections before sign-off. Return to Finding Review. The last Reviewer to save the draft checks the attestation and chooses Submit for Peer Review. A Publisher who has never saved content on this engagement inspects the same revision, then chooses Approve Report or Return to Author with a reason. Approval covers the full engagement, including every finding.

After approval, the Publisher opens Client Report. Print Full Report prepares both sections together. Choose a PDF destination in the browser to save a PDF. Download JSON creates a structured copy. Both requests recheck the approved revision on the server. The app does not send the report to anyone. A Reviewer can use Reopen Draft to withdraw approval for future exports. Existing downloads must be handled separately.

| Included in Client Output | Kept Internal |
| --- | --- |
| Engagement name, scope, objective, outcome and response targets | Authority reference, safety record, handover and incoming role |
| All event IDs, timestamps, team categories, types, labels and summaries | Reviewer identities, account identifiers and return reasons |
| Finding text, potential impact, limitations, citations, owners, dates and retest criteria | Recorded AI draft, attribution and reviewer explanation |
| Approved revision and approval time | Audit history and session information |

The JSON file contains the reviewed timestamps and targets. The printable report also calculates intervals from those values. Export controls cover the application’s export functions. Anyone who can read internal content could still copy it manually.

## Limits and Retention

- Each engagement supports up to 100 records and 30 findings. A single write is limited to 2 MiB. Use up to 120 characters for short fields and 1,600 for long fields.
- A workspace is the access boundary. A different engagement name provides no additional isolation. Use independent instances and databases where the readers differ.
- The current record replaces the previous draft. The revision counter and audit history do not provide full text version recovery. Back up the database separately.
- Managed retention runs from the most recent save, handover acceptance or review transition. Viewing or exporting a report does not renew it. Expired records are excluded immediately and pruned on startup and hourly. Downloaded files and backups have separate retention requirements.
