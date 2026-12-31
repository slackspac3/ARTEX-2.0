# How This Fork Differs From ARTEX

## Availability and Approval Updates

Compared with the assessment at `17eea23c`, the fork separates process health from readiness, replaces fixed managed account pauses with progressive client delays, protects drafts at expiry, and retains read-only approved client reports. The editor names invalid text fields and preserves Persian joiners and compound emoji. Account Oversight flags shared administration. CI adds portable Linux panel recovery and automatic denial and rate-limit regressions.

Managed extension capture remains unavailable. Service-specific grants remain unsupported. No wholesale upstream merge has been performed. Follow the [maintenance register](upstream-maintenance.md) for the three open upstream reviews and outstanding verification.

[Local Accounts](local-accounts.md) · [Integrated Reporting](../reporting/README.md#integrated-workspaces) · [Assessment Review](assessment-review.md) · [Verification](reporting-verification.md)

[ARTEX 2.0](https://github.com/slackspac3/ARTEX-2.0) is a fork of [BaaRai/ARTEX](https://github.com/BaaRai/ARTEX), customised for mature red teams. This page tracks the security, review and reporting changes maintained in this fork. The upstream project can evolve independently. The comparison records this fork’s changes and how to verify them. It does not establish certification.

## Installation Status

[artex-install-status-begin]: #

The CLI remains the intended installation method for ARTEX 2.0.

| Method | Scope | Status |
| --- | --- | --- |
| CLI | The full application runs directly on the host. A complete installation has not been verified. | Unverified |
| Docker | The fork no longer offers a reporting-only image. There is no verified full application image. | Withdrawn |

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit. [Installation FAQ](reporting-faq.md#installation-faq)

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

## Third Priority Review

Of 17 held upstream changes, this pass addresses nine sources through seven decisions. Four targeted changes, two read-only pilots and an authorisation review keep manual accounts and the release policy. The follow-up below tightens approval boundaries. The remaining eight held changes and 55 outside the shortlist are separate. A decision below does not imply adoption of the entire upstream change.

| Decision | Scope in ARTEX 2.0 | Evidence to Check |
| --- | --- | --- |
| Finding Integrity (#1572) | Recheck panel goals during individual finding deletion. No bulk deletion. | The last proof reopens the goal. A valid alternative keeps it met. A failed update rolls back the deletion. |
| [Panel Key Rotation](OPS.md#panel-key-rotation) (#2104) | Check the migration history without applying migrations. No objective presets. | Test compatible, older, newer and uninitialised stores and an interrupted publication. |
| [Archive Coverage](task-archive-storage.md#archive-coverage) (#2574) | Add omission counters while keeping the existing traffic formats. | Confirm measured zero, unknown history and drop markers. No stream bodies added. |
| Cancellation Tests (#2570) | Check paused deadlines and cancelled multipart uploads with disposable fixtures. | A paused deadline stays paused and cleanup failures remain visible. |
| [Retention Review](ai-governance.md#retention-review) (#2626) | Show age bands, running sessions and estimated field sizes. No expiry. | Verify mixed and untracked sessions stay out. Review holds independently. |
| [Resource & Cost](ai-governance.md#cost-estimate) (#2614) | Estimate recent usage costs with locally entered rates. No change to concurrency or retry settings. | Check token arithmetic and missing timing samples. Do not infer throttling. |
| [Authorisation and Audit Review](authorization-audit-review.md) (#2598, #2629, #2586) | Reject service-to-host promotion, hold incompatible exclusions and link panel receipts to results. | Check the original authority, confirm historical denials and distinguish a response from a database commit. |

See [Verification](reporting-verification.md#evidence-and-governance-checks) for repeatable checks and the limits of the results.

### Authorisation Follow-Up

Earlier versions could discard a port when saving host scope. ARTEX 2.0 rejects that request. Goal text, replacement URLs and combined decision requests cannot grant host-wide permission. The existing host scope model cannot enforce a service-only allowance. Audit History shows separate Request ID, Panel Response and Database Commit evidence. An older request with no result remains unresolved.

The [compatibility review](authorization-audit-review.md#historical-exclusions) preserves block patterns and checks their meaning before use. A policy that cannot be preserved stays on hold. These changes require no directory connection or database rewrite.

## Maintenance and Privacy Updates

This second group includes 32 changes from the [upstream review](#ten-upstream-safeguards). Each row credits its source and gives an acceptance check. The fork keeps its own sign-in rules, workspace boundaries and distribution status. Some entries update tests or documentation only.

Start with [Panel Device Sessions](device-sessions.md), [Model Timings](model-telemetry.md), [Prompt Size Warnings](local-models.md#prompt-size-warnings) and the [Maintenance FAQ](reporting-faq.md#maintenance-questions). Before upgrading a large database, read [History Index and Timing Columns](ARCHITECTURE.md#history-index-and-timing-columns). See [Test Coverage](testing-coverage.md#maintenance-checks) for the limits of the automated checks.

| Upstream Change | ARTEX 2.0 Behaviour | Acceptance Check |
| --- | --- | --- |
| [#2653](https://github.com/BaaRai/ARTEX/pull/2653) Device Sign-Out | End one other panel session with password confirmation. Page through longer lists in Account Security. | End a selected session on page two and recheck the current and unselected sessions. |
| [#2654](https://github.com/BaaRai/ARTEX/pull/2654) Model Timings | Report up to 200 recent calls for the configured workspace with first-output and total latency. | Check identical task IDs in different workspaces and exclude missing measurements from percentiles. |
| [#2105](https://github.com/BaaRai/ARTEX/pull/2105) Prompt Size Warnings | Estimate the initial share of a configured context window. Log only counters and role. | Check both sides of the 25% threshold and confirm no prompt text appears. |
| [#2633](https://github.com/BaaRai/ARTEX/pull/2633) Private Service Errors | Omit sensitive service response bodies and URLs from errors. | Check synthetic failures for leaked tokens, addresses and response content. |
| [#2634](https://github.com/BaaRai/ARTEX/pull/2634) Missing Service Credentials | Reject an empty Kubernetes service account token before making the request. | Use a blank fixture and confirm the client sends nothing. |
| [#2691](https://github.com/BaaRai/ARTEX/pull/2691) Redirect Refusal | The service client rejects redirects, including same-host redirects. | Check a redirect chain and verify no second request. |
| [#2616](https://github.com/BaaRai/ARTEX/pull/2616) Private Paths | Reject recognised absolute and sibling workspace paths in new intent summaries. File access permissions remain separate. | Check absolute and relative path examples alongside ordinary text. |
| [#2613](https://github.com/BaaRai/ARTEX/pull/2613) Disabled Integrations | Omit disabled external DNSLog from schemas and guidance. | Check the disabled and unreadable settings with cached views. |
| [#2568](https://github.com/BaaRai/ARTEX/pull/2568) Review Diagnostics | Record bounded stages, counts and validation outcomes for background review. | Inspect synthetic errors for sensitive text. |
| [#2448](https://github.com/BaaRai/ARTEX/pull/2448) Proxy Sign-In | Explain why HTTP Basic on `/api/` can break panel sign-in. | Confirm the proxy preserves the bearer header and separate reporting cookie. |
| [#2345](https://github.com/BaaRai/ARTEX/pull/2345) International Email | Encode non-ASCII display names in notification headers. | Round-trip display names and quoted addresses without delivering mail. |
| [#2575](https://github.com/BaaRai/ARTEX/pull/2575) Duplicate File Protection | Create a file only if its name is still free when the write begins. | Submit simultaneous creations and check one succeeds without overwriting. |
| [#2530](https://github.com/BaaRai/ARTEX/pull/2530) Workspace Labels | Connect file and folder inputs and the workspace sheet to accessible descriptions. | Check names and descriptions in the accessibility tree. |
| [#2600](https://github.com/BaaRai/ARTEX/pull/2600) Section Headings | Give interface sections a consistent heading hierarchy. | Navigate by heading and review the order. |
| [#2619](https://github.com/BaaRai/ARTEX/pull/2619) Task Status | Expose to-do status as text. | Read each state without using colour or icons. |
| [#2450](https://github.com/BaaRai/ARTEX/pull/2450) Log Controls | Name the filter and expose toggle state. | Focus each control and check its pressed state. |
| [#2667](https://github.com/BaaRai/ARTEX/pull/2667) Editor Labels | Associate each prompt label with its own text area. | Select the label and verify focus. |
| [#2666](https://github.com/BaaRai/ARTEX/pull/2666) File Tree Navigation | Give file actions accessible names and keyboard focus. | Tab through the Skills tree and check each available action. |
| [#2573](https://github.com/BaaRai/ARTEX/pull/2573) Paused Time | Count paused time once on restore or extension. | Compare the remaining duration before and after restoring a paused record. |
| [#2552](https://github.com/BaaRai/ARTEX/pull/2552) Question Checkpoints | Limit repeated writes during a response and flush pending changes at completion. | Verify the last checkpoint after a burst of updates. |
| [#2615](https://github.com/BaaRai/ARTEX/pull/2615) Operator Questions | Keep human questions available during an inactivity warning. | Confirm the warning is retained for its next eligible delivery. |
| [#2553](https://github.com/BaaRai/ARTEX/pull/2553) Large Histories | Read ordered pages of up to 2,000 rows within one consistent database snapshot. | Verify the paging index, page boundaries and complete order. |
| [#2639](https://github.com/BaaRai/ARTEX/pull/2639) Activity References | Resolve a cited activity by ID without loading a whole history. | Review multiple citations and verify the number of history reads. |
| [#2636](https://github.com/BaaRai/ARTEX/pull/2636) Service Hierarchy | Match saved WebSocket references to their service using the default port when omitted. | Check WS and WSS fixtures with competing parent records. |
| [#2576](https://github.com/BaaRai/ARTEX/pull/2576) Archive Order | Preserve the order of exchanges within the same second during paging and restore. | Compare a partial restore with its original timeline and check older archives. |
| [#2618](https://github.com/BaaRai/ARTEX/pull/2618) Update Checks | Release the shared lock while waiting for the update service. | Delay a synthetic response and check concurrent calls and cancellation. |
| [#2536](https://github.com/BaaRai/ARTEX/pull/2536) Backup Directory | Use portable directory permissions when creating a new backup destination. | Run the publication fixture with BSD-style option handling. |
| [#2533](https://github.com/BaaRai/ARTEX/pull/2533) Shutdown Test | Publish the fixture process ID after the termination handler is ready. | Send the test signal during backoff and normal operation. |
| [#2625](https://github.com/BaaRai/ARTEX/pull/2625) Release Notes | Keep indented code examples together when extracting release notes. | Run the extraction fixture with headings inside both fence styles. |
| [#2631](https://github.com/BaaRai/ARTEX/pull/2631) Web Test Discovery | Document automatic discovery of web test scripts. | Check the contributor instructions against the test runner. |
| [#2630](https://github.com/BaaRai/ARTEX/pull/2630) Writing Direction | Document direction metadata for each interface locale. | Review the locale registration checklist and direction tests. |
| [#2609](https://github.com/BaaRai/ARTEX/pull/2609) Simplified Chinese Guides | Provide fork-specific project, installation, security and contributor guides. | Validate the shared installation status and local links. |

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
| [Maintenance and Privacy](#maintenance-and-privacy-updates) | Added device sign-out, workspace timing, archive ordering, accessibility and privacy improvements. | Plan the index build and [review schema recovery](ARCHITECTURE.md#history-index-and-timing-columns). Recheck both sign-ins and existing backups. |

### Evidence and Governance

[Seven review decisions](#third-priority-review) add a transactional proof check, archive counts, maintenance safeguards and two aggregate views. Keep the UI, server and database on matching revisions. The activity migration does not backfill older sessions. Review [database recovery](ARCHITECTURE.md#history-index-and-timing-columns) before a downgrade.

### Dependency Controls

The reporting test database uses a digest-pinned PostgreSQL 16.16 Alpine base with signed package updates and rejects unmarked clusters. Existing Debian workspaces require a [logical migration](reporting-database-migration.md). The fork also excludes the original unpatched Python JSON distribution from its locked inputs. A critical or high finding fails the audit. [Review the baseline and remaining limits](dependency-remediation.md).

### Package Maintenance and Distribution

Administration > [Package Maintenance](package-maintenance.md) provides searchable guidance. The dashboard displays Database Patch Evidence for three PostgreSQL builds. The inherited release publisher is upstream-only. CI also publishes a separate Linux x86-64 panel recovery kit alongside both evidence downloads.

## Keeping This Comparison Current

For each change to a fork feature, update the affected row, its verification step, the relevant guide and the change log in the same change set. Document role or data changes before release. Every previously supported format needs an upgrade or rollback note. Keep examples fictional and rerun the local guide checker when headings, links or packaged documents change.
