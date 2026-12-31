# ARTEX 2.0 Reporting Workspaces

[artex-install-status-begin]: #

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit. [Installation FAQ](../docs/reporting-faq.md#installation-faq)

[artex-install-status-end]: #

## Integrated Workspaces

Review [Security and Evidence Questions](../docs/reporting-faq.md#security-and-evidence-questions) before changing destinations or reviewing a signed archive. Named workspace accounts and the [panel recovery procedure](../docs/local-accounts.md#panel-password-recovery) remain separate.

In an existing ARTEX 2.0 panel, open Assurance Center and select Red Team Workspaces. The six workspaces share the panel and API. The separate reporting Docker option has been withdrawn. No additional reporting service is required.

| Goal | Next Step |
| --- | --- |
| Review an example | Use Local Preview with fictional data. Edits stay in the current tab. |
| Save a draft | Use a Reviewer account in a workspace with [manual accounts](../docs/assurance-center.md#manual-accounts). |
| Approve and export a report | Use a separate Publisher who did not contribute to the report. |
| Preserve an older workspace | Keep its database, configuration and recovery material together. Read [Existing Standalone Data](#existing-standalone-data) before changing it. |

The web and API revisions must match. The integrated database uses the assurance governance, engagement report and local account migrations. A panel sign-in alone does not grant permission to read managed reports.

[Workspace Walkthrough](../docs/red-team-workspaces.md) · [Local Accounts](../docs/local-accounts.md) · [Infrastructure and OT Assessment Review](../docs/assessment-review.md) · [Troubleshooting](../docs/reporting-faq.md)

The integrated panel records [request and result evidence](../docs/authorization-audit-review.md#reading-audit-history). The reporting fixture tests accounts and reporting data separately. It cannot certify a service restriction or an external outcome.

## Existing Standalone Data

Withdrawing the Docker option does not remove an existing installation or transfer any reports. Do not point the integrated service at a standalone volume. Preserve the original revision, project name, configuration, workspace binding, database backup and protected credentials. Keep live records out of test fixtures.

The [recovery guide](../docs/reporting-database-migration.md) covers older standalone workspaces. Test recovery on an isolated copy before retiring any service. No automatic import into the integrated database is provided.

CI runs an isolated [reporting test fixture](../docs/reporting-verification.md) with disposable accounts and synthetic records. Its results describe component behavior. See [Installation Scope](../INSTALL.md#installation-scope) for current availability.

## Upgrading Existing Reports

Account migration and report upgrades are separate. For an earlier external binding, use the [local account transition procedure](../docs/local-accounts.md) on an isolated copy first. The following steps apply to a deployment that already uses manual local accounts.

1. Take and verify a backup before the change. Retain the matching previous application image and configuration. Stop writes while replacing the application.
2. Treat database migrations, account transitions and changes to report format as separate decisions. For integrated reporting, update the editor and API together and refresh open sessions. Use the [recovery guide](../docs/reporting-database-migration.md) for existing standalone data.

3. Confirm that an existing approved report still opens and that a new draft offers Service Coverage. Original records remain in the single-timeline format. Conversion occurs only when a Reviewer selects Upgrade Draft and saves. All converted evidence starts internal.
4. Version 2 report content uses the existing JSONB column with a new record shape. Managed local accounts require `assurance_accounts.sql`. [Approval History](../docs/red-team-workspaces.md#review-an-approved-version) also requires `engagement_approvals.sql`. Verify the stored public projection and oversight events after reopening an approved test record. Older services cannot interpret the new layout. Never mix service versions against one database. To roll back, restore the verified pre-upgrade backup into a separate volume and start its matching application. Coordinate any later writes before switching back.
