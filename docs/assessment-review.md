# Infrastructure and OT Assessment Review

The OSI layer filters include their visible L1 to L7 labels in their accessible names. The [explainability checks](reporting-verification.md#coverage-and-limitations) exercise six evidence decisions with synthetic cases. These checks cannot validate live model accuracy, physical conditions or OT safety.

[Integrated Reporting](../reporting/README.md) · [Workspace Guide](red-team-workspaces.md) · [FAQ](reporting-faq.md) · [Verification](reporting-verification.md)

In [the integrated workspace](../reporting/README.md#integrated-workspaces), a local Administrator creates separate [Reviewer and Publisher accounts](assurance-center.md#manage-accounts). Use an independent Publisher for approval. Local Preview runs without accounts or saved reports.

Use ARTEX 2.0 to prepare an after-action report for a completed exercise. The six modules share the existing workspaces. The editor accepts manually written summaries. It has no device connections, live log ingestion, file upload or AI service dependency.

The [browser and publication checks](reporting-verification.md#automated-checks) use synthetic records. A passing exercise fixture demonstrates how the interface represents a claim. It cannot verify a live model, a physical process or an actual operational outcome.

## Start With Harbor Relay

In Local Preview, choose Infrastructure & OT Example. The fictional Harbor Relay exercise opens in Joint Debrief. Load Example returns to the payments exercise. Reloading the page discards local edits. Use fictional records in preview.

| Where to Look | Try This | Expected Result |
| --- | --- | --- |
| Joint Debrief | Compare All Evidence with Client Evidence. | Cloud Service took eight minutes. The internal facilities receipt has an interval of 8 to 16 minutes. The client sees no acknowledgment time because E-08 is internal. Both facilities results remain Unverified for different reasons. |
| Engagement Brief | In Service Coverage, select L1, L3 and L7 in turn. Select All Layers to reset. | Facilities Link, Network Delivery and Cloud Service appear respectively. One of two in-scope objectives has a conclusive result. One further objective was excluded. |
| Red Team Log | Inspect E-08 in Evidence Review. | The provisional receipt has a contrary account. It stays out of the client appendix. |
| Shift Handover | Read Operations Handover alongside the incoming role and open question. | The SOC account and the operations owner's determination are separate. |
| Finding Review | Inspect the original draft, disposition, cited evidence and retest. | The claim about a plant outage exceeds the tabletop evidence. The follow-up covered one shift and cannot establish closure. |
| Client Report | Review the executive brief, technical appendix and OSI Layer Index. | E-08, private notes, attribution, stop authority and draft wording are absent. The service names and approved client text remain visible. |

## Service Coverage

Choose Add Objective. Enter a client-safe service alias, responsible role, objective, evidence basis and at least one OSI layer. Choose Infrastructure, Cloud, Identity, OT, Facilities or Application as the profile. Use separate objectives for different evidence bases or services. A layer filter changes the visible rows only.

| OSI Layer | Example of Reviewed Evidence | Interpretation Limit |
| --- | --- | --- |
| L1 Physical | Carrier incident summary | Communications loss alone cannot prove physical damage. |
| L2 Data Link | Local network maintenance record | Local availability cannot establish end-to-end delivery. |
| L3 Network | Approved boundary review | A design document does not demonstrate enforcement. |
| L4 Transport | Aggregate delivery record | Delivery does not demonstrate application acceptance. |
| L5 Session | Support-session handover | A session alone cannot establish who exercised control. |
| L6 Presentation | Approved unit and format review | Confirm timestamps, representation and interpretation. |
| L7 Application | Reviewed transaction result | One instance cannot establish the behavior of every transaction. |

Mark a result Met or Gap only with at least one client-visible evidence reference. Choose Unverified when evidence is incomplete, Not Assessed when the team did not evaluate it, or Excluded for an agreed boundary. Explain exclusions and unverified results in Outcome Rationale.

The denominator includes every objective except Excluded. The numerator counts Met and Gap once each, even if an objective carries multiple layer tags. The count describes documented conclusions. It is not a score of security effectiveness. Each row retains its evidence basis.

## Response Timelines

In Red Team Log, use Add Response to create one timeline per alert. Default response targets in Engagement Brief apply to new timelines. Use the selected response to edit its name and targets. Use separate responses for overlapping alerts. Unassigned observations can describe the exercise as a whole.

Use UTC times to minute precision. Record one Alert Created, Acknowledged, Duty Lead Notified and Alert Closed milestone at most per response. An endpoint can remain missing. A notification never substitutes for acknowledgment. Timings use the matching alert as the start, including across midnight. Avoid inferring a time from a different response.

Enter clock uncertainty as the maximum error in minutes at each endpoint. A zero value treats the time as exact at the recorded precision. ARTEX 2.0 subtracts the sum of errors from elapsed time for the lower bound and adds it for the upper bound. A maximum equal to the target is within target. A minimum above the target is late. Missing, ambiguous, reversed or indeterminate timing cannot establish a target result. A recorded end strictly before its alert must be corrected before saving.

In Harbor Relay, the facilities alert at 09:03 and provisional acknowledgment at 09:15 have two minutes of uncertainty each. Twelve minutes minus four gives eight. Twelve plus four gives sixteen. The ten-minute target falls inside that interval.

## Evidence Review

Keep original records with their approved custodian. Enter short aliases, observations and sanitized accounts. New records are internal by default. Select Include in Client Report only after reviewing the displayed fields. Editing a published event's client fields clears that selection. Review the changed text before including it again.

Client Evidence recalculates timing from included events only. A response with no published events is omitted. Internal references disappear from client citations. A selected event can appear even when no finding cites it. Removing an event also removes its references from objectives, supporting and contrary evidence, and retests.

Internal means visible to eligible workspace Reviewers and Publishers. It does not provide a private area for one author. Use separate workspaces and storage when audiences differ. The software cannot prevent someone from copying text into a public field.

## OT Exercise Review

An OT or Facilities objective opens the operational review. Use one operational context per engagement. Enter a process alias, operations owner and internal stop authority. A zone or conduit alias is optional and independent of OSI layers. Review process continuity and safety separately.

Use Unverified or Out of Scope for tabletop exercises and document reviews. An impact determination requires all OT and facilities objectives to have an Observed basis and a client-safe owner approval reference. The application checks the fields. A person must check the actual authority and underlying evidence. Changing to a non-observed basis prompts you to clear incompatible determinations. Removing the final industrial objective removes its review.

## Finding Quality Review

Choose a service objective and classify records as supporting or contrary. An event cannot occupy both roles for one finding. Record the observed result, potential impact, limitations, owner, due date and retest criterion. A finding needs at least one published supporting reference.

For AI-assisted wording, enter the sanitized draft, its source, a human explanation and a completed Reviewer Disposition. Compare the proposed client statement with the draft before deciding. A human remains accountable. The internal review shows the following six local checks.

| Skill | How to Interpret It |
| --- | --- |
| Scope Reviewer | Checks the objective status, basis and layer-specific limitations. A small set of English phrases prompts a second look at claims about real impact. |
| Clock Reviewer | Recalculates acknowledgment and notification for cited responses. Check the linked start and end records and their uncertainty. |
| Evidence Reviewer | Counts supporting and contrary records and checks whether AI provenance and a decision remain outstanding. |
| OT Impact Reviewer | Shows separate continuity and safety results with the evidence-basis and owner-reference requirements. |
| Publication Reviewer | Compares visible and withheld citations, checks the aliases and summaries, and flags possible email addresses in selected fields. |
| Retest Reviewer | Checks scope comparability and whether new public records support the follow-up decision. |

These checks run on the current draft. They are deterministic prompts for review. They neither send evidence to a model nor establish the truth of a sentence. The English phrase and email checks can miss issues or flag harmless wording. Read every public field. The server enforces required data and approval checks independently.

## Remediation and Retest

Choose Add Retest in Finding Review. Use Approved Baseline to identify the earlier approved report, revision and original success criterion. Record scope comparison, follow-up evidence and decision rationale. Use Pending Validation for a completed ticket with no comparable exercise. Use Still Open when the issue persists.

Verified Closed requires Comparable scope and at least one published record outside the finding's original supporting evidence. Changing scope or withdrawing the last eligible citation invalidates a closure. Check the baseline with the owner. The reference is manually supplied and does not retrieve another engagement or extend its retention.

## Publication and Compatibility

Preview Client Report before submission. Follow the [independent approval workflow](red-team-workspaces.md#6-client-report) to print or download JSON. Read the approved JSON as a structured record of the response targets, events and decisions. The printed report calculates the intervals from the released events.

Older reports retain their original single timeline and publication behavior. To convert an editable original draft, open Engagement Brief and choose Upgrade Draft. Confirm the service objectives, reconnect findings, review any supplied AI decisions and select each event to publish again. Saving the upgrade is permanent. Reopening an approved record withdraws approval. Keep older downloads under the original retention and access rules.
