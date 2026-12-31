# ARTEX 2.0 Installation Video Script

[artex-install-status-begin]: #

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

## Installation Status Walkthrough

This short video explains what an ARTEX 2.0 CI run proves. Use a synthetic demonstration and mask all personal details, private paths, tokens and passwords. Keep the [installation guide](../INSTALL.md#installation-scope) visible when describing current support.

| Time | Visual | Voiceover |
| --- | --- | --- |
| 0:00 to 0:15 | Installation Status | The CLI remains unverified end to end. The reporting-only Docker option has been withdrawn. |
| 0:15 to 0:30 | Assurance Center > Red Team Workspaces | Reporting remains in the integrated workspace. Existing data is not migrated or deleted by the withdrawal. Preserve earlier configurations, volumes and backups. |
| 0:30 to 0:45 | [Privacy Checks](../INSTALL.md#privacy-checks) | Permission checks and synthetic exclusions help identify privacy risks. They do not test installation. |
| 0:45 to 1:00 | [Verify the Downloads](testing-coverage.md#verify-the-downloads) | Match the commit and run attempt before opening the results. Downloads contain dependency audit and test evidence only. |
| 1:00 to 1:15 | Release Readiness Dashboard | Check the outstanding items and [coverage limits](reporting-verification.md#coverage-and-limitations). A successful run does not verify a complete installation. |

## Review Before Recording

Confirm the titles, links and status labels against the selected revision. Use the [installation FAQ](reporting-faq.md#installation-faq) for follow-up questions. Avoid showing retired packages as current installation options.
