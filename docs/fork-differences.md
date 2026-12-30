# How This Fork Differs From ARTEX

[Local Accounts](local-accounts.md) · [Reporting Installation](../reporting/README.md) · [Assessment Review](assessment-review.md) · [Verification](reporting-verification.md)

[ARTEX 2.0](https://github.com/slackspac3/ARTEX-2.0) is a fork of [BaaRai/ARTEX](https://github.com/BaaRai/ARTEX), customised for mature red teams. This page tracks the security, review and reporting changes maintained in this fork. The upstream project can evolve independently. The comparison records this fork’s changes and how to verify them. It does not establish certification.

## Installation Status

[artex-install-status-begin]: #

ARTEX 2.0 has two intended installation paths for the same application. Neither has a verified end-to-end installation for this fork.

| Path | Intended Experience | Full Installation |
| --- | --- | --- |
| CLI | The application runs directly on the host. The operator manages the local requirements. | Unverified |
| Docker | The packaged application and its required services run together. The host supplies the container runtime. | Unverified |

`verified-reporting-<attempt>` · The Docker archive covers standalone reporting only. Full ARTEX 2.0 installation remains unverified. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

The fork adds [read-only file checks](../INSTALL.md#privacy-checks), synthetic Git and Docker privacy tests and [verification of all four Actions ZIPs](testing-coverage.md#verify-the-downloads). The dashboard tracks [the two full installation gaps](../INSTALL.md#outstanding-verification) independently.

## Choose the Right Surface

| Product Area | What This Fork Adds | How to Verify It |
| --- | --- | --- |
| Product Name | The panel and reporting interface use ARTEX 2.0. Image titles are `ARTEX 2.0` and `ARTEX 2.0 Reporting`. | Check the sign-in page, [executive summary](assurance-center.md) and [Client Report](red-team-workspaces.md#6-client-report). Both JSON download names start with `ARTEX-2.0-`. |
| Integrated Panel | An Assurance Center outside the ordinary panel views, with independent roles, retention, decision history and summary exports. Existing panel credentials remain separate. | Open Assurance Center. A reporting account alone cannot sign in to the original panel. |
| Administrator Setup | A private file holds the panel’s one-hour setup token. Managed reporting requires a workspace-specific setup code and a new password. Both account stores use salted Argon2id for new passwords. | Check [First Administrator](local-accounts.md#first-administrator), sign out and restart. Confirm the code no longer works. |
| Identity | Local reporting accounts created manually by an Administrator. No company directory, tenant registration, Microsoft callback, synchronization or public signup. | In a managed installation, sign in with the first local administrator. Open Manage Accounts and create separate Reviewer and Publisher users. |
| Reporting Workflow | Engagement Brief, Red Team Log, Shift Handover, Finding Review, Joint Debrief and Client Report share a revision. | Walk through [Project Kestrel](red-team-workspaces.md#walk-through-the-example) and check that unsaved preview edits disappear on reload. |
| Evidence and Timing | Multiple independent responses with uncertainty, internal accounts, publication choices and a client-safe timeline. | In Harbor Relay compare All Evidence and Client Evidence. The provisional receipt disappears, leaving acknowledgment unverified. |
| Coverage and OT | Service objectives can reference any of the seven OSI layers. Operations and safety outcomes are reviewed separately. | Filter by L1 through L7 and verify that a multi-layer objective still counts once. A tabletop cannot confirm an operational impact. |
| Explainability | Six deterministic review skills examine the evidence, scope, timing, operational claims, publication and retest. AI-assisted wording carries a draft, attribution and human decision. | Open Finding Quality Review. Inspect a cited record and check the proposed client wording. No reporting step sends a model request. |
| Remediation | A retest records its approved baseline reference, scope comparison, evidence and decision. | Try a narrower follow-up. Verified closure requires comparable scope and fresh public evidence. |
| Distribution | A separate reporting-only Docker image with an in-memory demo, a managed database option and ten local help pages. | Start [Quick Preview](../reporting/README.md#quick-preview). Open the footer links without external network access. |

## What Remains Separate

The standalone reporting image does not run the panel, execution services or an AI provider. Reviewers enter approved summaries of completed exercises. Original records remain with the evidence custodian. A manually entered approval reference does not verify the original signature. The reporting module cannot establish safety from a communication alert.

The integrated panel retains its own local account and session controls. Managed reporting adds a gate in front of the panel API. An Administrator of the reporting workspace still needs the panel's normal credentials for panel access. Other reporting roles cannot enter that API through the managed gate.

## Change History

| Milestone | Change | Upgrade Note |
| --- | --- | --- |
| Assurance Center | Added independent review, approvals, audit records and lifecycle controls. | Check the workspace binding and retention defaults before storing records. |
| Six Workspaces | Added linked reporting screens, a dedicated reporting service and Docker preview. | Existing original-format reports keep their publication behavior until explicitly upgraded. |
| Version 2 Reporting | Added the six assessment modules, seven-layer service coverage and six review explanations. | Keep the installed web and API revisions together. Converting a draft requires reviewing the publication choices again. |
| Local Account Release | Removed the directory sign-in flow, introduced manual account administration, and packaged the local setup and comparison guides. | A legacy directory binding blocks ordinary startup. Follow [Local Accounts](local-accounts.md) on an isolated restored copy before any planned transition. |
| First-Use Security | Added one-time setup, password confirmation and a shared Argon2id implementation. | Existing panel bcrypt records upgrade on successful sign-in. An unclaimed reporting setup code expires after one hour. |
| Fork Identity | Updated the homepage, translated READMEs and installation paths to identify ARTEX 2.0. | Check the repository owner and source revision before choosing a package. Upstream builds have a separate release history. |
| Product Branding | Extended the ARTEX 2.0 name to the interface, reports, guides and image titles. | Update any download filters for the new file names. The JSON schema, panel username `ARTEX`, image names, Compose services and configuration keys are unchanged. |
| Continuous Integration | The [Release Readiness Dashboard](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/testing-coverage.md) tracks 15 release checks, ten quality checks and baseline suites. The fork adds managed browser sessions, role checks, schema recovery, TLS, load, dependency scanning, SBOM and signed reporting manifests. | Match the run to the commit. Check incomplete live or human evidence and [remaining gaps](reporting-verification.md#coverage-and-limitations). Automated jobs do not deploy releases. |

### Dependency Controls

The managed reporting database uses a digest-pinned PostgreSQL 16.16 Alpine base with signed package updates and rejects unmarked clusters. Existing Debian workspaces require a [logical migration](reporting-database-migration.md). The fork also excludes the original unpatched Python JSON distribution from its locked inputs. A critical or high finding blocks release verification. [Review the baseline and remaining limits](dependency-remediation.md).

### Package Maintenance and Distribution

The fork adds a searchable [Package Maintenance](package-maintenance.md) module under Administration, the same offline guide in Reporting Help and a Database Patch Evidence disclosure in the dashboard. All three PostgreSQL builds must pass the BusyBox version check. The integrated database retains its official entrypoint. The reporting guard remains separate. The inherited release publisher is upstream-only. This fork distributes run-specific reporting artifacts through Actions.

## Keeping This Comparison Current

For each change to a fork feature, update the affected row, its verification step, the relevant guide and the change log in the same change set. Document role or data changes before release. Every previously supported format needs an upgrade or rollback note. Keep examples fictional and rerun the local guide checker when headings, links or packaged documents change.
