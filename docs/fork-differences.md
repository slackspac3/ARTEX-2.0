# How This Fork Differs From ARTEX

[Local Accounts](local-accounts.md) · [Integrated Reporting](../reporting/README.md#integrated-workspaces) · [Assessment Review](assessment-review.md) · [Verification](reporting-verification.md)

[ARTEX 2.0](https://github.com/slackspac3/ARTEX-2.0) is a fork of [BaaRai/ARTEX](https://github.com/BaaRai/ARTEX), customised for mature red teams. This page tracks the security, review and reporting changes maintained in this fork. The upstream project can evolve independently. The comparison records this fork’s changes and how to verify them. It does not establish certification.

## Installation Status

[artex-install-status-begin]: #

The CLI remains the intended installation method for ARTEX 2.0.

| Method | Scope | Status |
| --- | --- | --- |
| CLI | The full application runs directly on the host. A complete installation has not been verified. | Unverified |
| Docker | The fork no longer offers a reporting-only image. There is no verified full application image. | Withdrawn |

Reporting remains in Assurance Center. CI downloads contain test results and dependency audit evidence only. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

The fork adds [read-only file checks](../INSTALL.md#privacy-checks), synthetic Git and Docker privacy tests and [verification of both CI evidence ZIPs](testing-coverage.md#verify-the-downloads). The dashboard tracks [the two full installation gaps](../INSTALL.md#outstanding-verification) independently.

## Choose the Right Surface

| Product Area | What This Fork Adds | How to Verify It |
| --- | --- | --- |
| Product Name | The panel and reporting interface use ARTEX 2.0. | Check the sign-in page, [executive summary](assurance-center.md) and [Client Report](red-team-workspaces.md#6-client-report). Both JSON download names start with `ARTEX-2.0-`. |
| Integrated Panel | An Assurance Center outside the ordinary panel views, with independent roles, retention, decision history and summary exports. Existing panel credentials remain separate. | Open Assurance Center. A reporting account alone cannot sign in to the original panel. |
| Administrator Setup | A private file holds the panel’s one-hour setup token. Managed reporting requires a workspace-specific setup code and a new password. Both account stores use salted Argon2id for new passwords. | Check [First Administrator](local-accounts.md#first-administrator), sign out and restart. Confirm the code no longer works. |
| Identity | Local reporting accounts created manually by an Administrator. No company directory, tenant registration, Microsoft callback, synchronization or public signup. | In a managed installation, sign in with the first local administrator. Open Manage Accounts and create separate Reviewer and Publisher users. |
| Reporting Workflow | Engagement Brief, Red Team Log, Shift Handover, Finding Review, Joint Debrief and Client Report share a revision. | Walk through [Project Kestrel](red-team-workspaces.md#walk-through-the-example) and confirm the approval and export controls on synthetic records. |
| Evidence and Timing | Multiple independent responses with uncertainty, internal accounts, publication choices and a client-safe timeline. | In Harbor Relay compare All Evidence and Client Evidence. The provisional receipt disappears, leaving acknowledgment unverified. |
| Coverage and OT | Service objectives can reference any of the seven OSI layers. Operations and safety outcomes are reviewed separately. | Filter by L1 through L7 and verify that a multi-layer objective still counts once. A tabletop cannot confirm an operational impact. |
| Explainability | Six deterministic review skills examine the evidence, scope, timing, operational claims, publication and retest. AI-assisted wording carries a draft, attribution and human decision. | Open Finding Quality Review. Inspect a cited record and check the proposed client wording. No reporting step sends a model request. |
| Remediation | A retest records its approved baseline reference, scope comparison, evidence and decision. | Try a narrower follow-up. Verified closure requires comparable scope and fresh public evidence. |
| Distribution | Reporting stays in Assurance Center. The separate Docker installer has been withdrawn. | Check [Installation Status](#installation-status) and the [two evidence downloads](testing-coverage.md#verify-the-downloads). |

## Ten Upstream Safeguards

The review compared [the shared fork point](https://github.com/BaaRai/ARTEX/commit/80e73dab1ab3dfe7ca3b6fc9d2d9f9592e768091) with [the upstream snapshot](https://github.com/BaaRai/ARTEX/commit/1f40134396f3908879995695536d45ea602376bb). These are selective changes from 114 main-branch changes across 243 commits. The links credit the original contributors. ARTEX 2.0 retains manual accounts, independent review roles and its own CI and distribution policy.

| Upstream Change | ARTEX 2.0 Behaviour | Acceptance Check |
| --- | --- | --- |
| [#2608](https://github.com/BaaRai/ARTEX/pull/2608) Password Recovery | Parse legacy configuration as data. The fork also uses its shared Argon2id policy, protected input and one transaction. | Verify rejection of unclaimed accounts, invalid passwords and rollback on a failed session write. |
| [#2587](https://github.com/BaaRai/ARTEX/pull/2587) Initial Approval | A public suffix cannot become an automatic initial approval. | Check that an overly broad entry is refused. Audit existing permissions separately. |
| [#2649](https://github.com/BaaRai/ARTEX/pull/2649) Saved Secrets | Only provider and sync credential protection is included. Changing destinations requires a fresh key when one is stored. | Change the destination during an edit. Confirm the previous secret cannot transfer. |
| [#2658](https://github.com/BaaRai/ARTEX/pull/2658) Webhooks | A generic webhook refuses a redirect to another origin. | Use a synthetic receiver and confirm no message reaches the other origin. |
| [#2674](https://github.com/BaaRai/ARTEX/pull/2674) Notification Clients | Apply the same scheme, host and effective port checks at each redirect. | Reject a port change or downgrade, including a later redirect. |
| [#2562](https://github.com/BaaRai/ARTEX/pull/2562) Messaging URLs | Validate custom Telegram API base URLs and avoid token-bearing error messages. | Reject embedded credentials, query strings, fragments and malformed addresses. |
| [#1472](https://github.com/BaaRai/ARTEX/pull/1472) View Isolation | Keep company data, selections, loading errors and sync drafts tied to the active view. | Switch companies while results are pending and verify no stale rows or counts appear. |
| [#2561](https://github.com/BaaRai/ARTEX/pull/2561) Request Headers | Keep panel authentication separate from Assurance Center cookies. | A reporting sign-in failure must not clear the panel session or forward its bearer token. |
| [#2548](https://github.com/BaaRai/ARTEX/pull/2548) Evidence Authenticity | Optionally verify an externally signed evidence ZIP using an independently trusted Ed25519 public key. | Reject a changed archive, a malformed signature and a different public key. |
| [#2572](https://github.com/BaaRai/ARTEX/pull/2572) Finding Attribution | Choose a stable parent in the finding asset tree when several services share a host. | Compare repeated reads of synthetic data. Confirm stable grouping and membership. |

See [Panel Password Recovery](local-accounts.md#panel-password-recovery), [Detached Signatures](vulnerability-traffic-evidence.md#detached-signatures) and [Troubleshooting](reporting-faq.md#security-and-evidence-questions). These checks do not grant permission, certify an AI conclusion or establish isolation between deployments.

## What Remains Separate

Reviewers enter approved summaries of completed exercises. Original records remain with the evidence custodian. A manually entered approval reference does not verify the original signature. The reporting module cannot establish safety from a communication alert.

The integrated panel retains its own local account and session controls. Managed reporting adds a gate in front of the panel API. An Administrator of the reporting workspace still needs the panel's normal credentials for panel access. Other reporting roles cannot enter that API through the managed gate.

## Change History

| Milestone | Change | Upgrade Note |
| --- | --- | --- |
| Assurance Center | Added independent review, approvals, audit records and lifecycle controls. | Check the workspace binding and retention defaults before storing records. |
| Six Workspaces | Added linked reporting screens and a shared review workflow. | Existing original-format reports keep their publication behavior until explicitly upgraded. |
| Version 2 Reporting | Added the six assessment modules, seven-layer service coverage and six review explanations. | Keep the installed web and API revisions together. Converting a draft requires reviewing the publication choices again. |
| Local Account Release | Removed the directory sign-in flow, introduced manual account administration, and packaged the local setup and comparison guides. | A legacy directory binding blocks ordinary startup. Follow [Local Accounts](local-accounts.md) on an isolated restored copy before any planned transition. |
| First-Use Security | Added one-time setup, password confirmation and a shared Argon2id implementation. | Existing panel bcrypt records upgrade on successful sign-in. An unclaimed reporting setup code expires after one hour. |
| Fork Identity | Updated the homepage, translated READMEs and installation paths to identify ARTEX 2.0. | Check the repository owner and source revision before choosing a package. Upstream builds have a separate release history. |
| Product Branding | Extended the ARTEX 2.0 name to the interface, reports, guides and image titles. | Update any download filters for the new file names. The JSON schema, panel username `ARTEX`, image names, Compose services and configuration keys are unchanged. |
| Continuous Integration | The [Release Readiness Dashboard](testing-coverage.md) tracks component, baseline and quality checks. CI covers browser sessions, role checks, schema recovery, TLS, load and dependency scanning. | Match the run to the commit. Check incomplete live or human evidence and [remaining gaps](reporting-verification.md#coverage-and-limitations). |
| Docker Withdrawal | Removed the standalone reporting option and its image downloads. Reporting remains in Assurance Center. | Existing data is neither removed nor automatically migrated. Preserve the original configuration, database volumes and protected backups. |

### Dependency Controls

The reporting test database uses a digest-pinned PostgreSQL 16.16 Alpine base with signed package updates and rejects unmarked clusters. Existing Debian workspaces require a [logical migration](reporting-database-migration.md). The fork also excludes the original unpatched Python JSON distribution from its locked inputs. A critical or high finding fails the audit. [Review the baseline and remaining limits](dependency-remediation.md).

### Package Maintenance and Distribution

Administration > [Package Maintenance](package-maintenance.md) provides searchable guidance. The dashboard displays Database Patch Evidence for three PostgreSQL builds. The inherited release publisher is upstream-only. The fork uploads only test coverage and dependency audit evidence.

## Keeping This Comparison Current

For each change to a fork feature, update the affected row, its verification step, the relevant guide and the change log in the same change set. Document role or data changes before release. Every previously supported format needs an upgrade or rollback note. Keep examples fictional and rerun the local guide checker when headings, links or packaged documents change.
