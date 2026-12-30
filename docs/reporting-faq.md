# Reporting FAQ and Troubleshooting

[Choose an Installation](../reporting/README.md) · [Workspace Guide](red-team-workspaces.md) · [Verification Guide](reporting-verification.md)

## Installation FAQ

[artex-install-status-begin]: #

ARTEX 2.0 has two intended installation paths for the same application. Neither has a verified end-to-end installation for this fork.

| Path | Intended Experience | Full Installation |
| --- | --- | --- |
| CLI | The application runs directly on the host. The operator manages the local requirements. | Unverified |
| Docker | The packaged application and its required services run together. The host supplies the container runtime. | Unverified |

`verified-reporting-<attempt>` · The Docker archive covers standalone reporting only. Full ARTEX 2.0 installation remains unverified.

[artex-install-status-end]: #

### Why Are There Two Paths if Both Use a Terminal?

CLI and Docker describe who manages the application and its dependencies. Using a terminal to manage containers still counts as Docker. The reporting preview, managed reporting and the PostgreSQL image are components or modes. None constitutes a third full installation path.

### Does a Green Check Mean That Both Paths Work?

Read the job name, revision and result together. A green check applies to the tests that ran. The database audit checks package inventories, and the reporting checks use synthetic records. Neither proves a complete application installation. Look for separate verification of each path and check [remaining gaps](reporting-verification.md#coverage-and-limitations).

### How Do I Know Which Build I Have?

Record the repository owner, commit, artifact name and checksum before comparing results. An upstream release and a fork commit have different origins. A matching checksum confirms file integrity, while the build record identifies what was packaged. Keep tokens, passwords, environment files and real customer data out of support requests.

### What if a Docker Privacy Check Fails?

Stop sharing the affected build. The check uses fictional files, so a failure alone does not show that a real secret was exposed. Review the affected ignore policy and the location of your own secrets. If a real credential reached a shared image, builder or cache, follow the appropriate incident process and rotate that credential. A corrected ignore file only affects future builds.

### Why Does the File Check Say INCOMPLETE?

The command checks known filenames in one directory. Check for a typo, missing permissions, an empty directory or an unsupported platform. Windows needs a manual review of Effective Access. Exit 2 means the check could not finish. Exit 1 means review the entries it flagged. A pass still requires checking the expected owner, service access and any absent files. See [Privacy Checks](../INSTALL.md#privacy-checks).

### Can I Check Git Without Docker?

Yes. From the repository root, run `python3 -B .github/ci/check-build-privacy.py --git-only` with Git and Python 3.10 or later. This checks temporary fictional files only. A tracked file can still appear in Git after an ignore rule changes. Keep real secrets outside the checkout. See [Outstanding Verification](../INSTALL.md#outstanding-verification) for the scope of each path.

### What if the ZIP Check Fails?

Stop before extracting, opening or loading the contents. Match the repository, run attempt, full commit, artifact type and ZIP digest. A digest for the inner image or a different attempt cannot verify the ZIP. Download the same artifact again and follow [Verify Downloads](package-maintenance.md#verify-downloads). If it still fails, keep the file isolated and report the run ID and error privately. Never replace the expected digest with one computed from the suspect ZIP.

## Package Updates and Downloads

### Why Do I See Only the Reporting Editor?

The `verified-reporting-<attempt>` artifact provides the standalone editor. It excludes the main application and its supporting services. Changing a reporting role or a setup code cannot add them. Keep existing data and credentials intact. Check the archive name and [installation scope](../INSTALL.md#installation-scope) before deciding which product a test covered.

### Why Are Releases and Packages Empty?

The fork's workflow uploads run-specific Actions artifacts. It does not create a GitHub Release or publish to a registry. The inherited release job checks the upstream repository name. Use [Verify Downloads](package-maintenance.md#verify-downloads) to check the reporting archive. Automated verification of a database or the reporting service does not cover the combined image.

### Why Is BusyBox Still at r9?

Check the running container and its image ID. A restart alone keeps the existing image. Compare it against the verified replacement after a planned recreation. Check for local overrides or old tags. An old fixture or the original parent in a cache is separate from the running container. Follow [Package Maintenance](package-maintenance.md#patch-postgresql-and-busybox).

### What If the Database Image Will Not Start?

If Compose rejects `dockerfile_inline`, check the Compose plugin version and BuildKit. If Helm reports `ErrImageNeverPull`, verify that the patched image is preloaded on the selected node or use a reviewed private digest with the correct pull policy. Never bypass package verification. For a legacy reporting cluster preserve the original volume and follow [Database Migration](reporting-database-migration.md).

## First Checks

For a source checkout, the [Fresh Installation Check](reporting-verification.md#fresh-installation-check) tests a disposable copy. It does not connect to the installation you are troubleshooting. Use the checks below for that installation.

### Where Is the Test Report?

Open the [Release Readiness Dashboard guide](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/testing-coverage.md#find-a-report). Download the report for the correct commit and attempt. Check the artifact upload step if it is missing. A skipped release after a failed prerequisite is expected. Resolve the earlier failure before using a new image.

### Why Does a Green Run Still Need Review?

Critical and high findings block release verification. Review lower severities, unknowns and [audit limitations](dependency-remediation.md) in the context of the release. Check `advisories.json` for the exact image ID, versions and findings. Live AI and notification probes require dedicated test credentials. Touch emulation cannot replace physical review. See [Release Checks](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/testing-coverage.md#release-checks).

### What If the Reporting Screen Stays Blank After a Local Build?

Reinstall the reporting lockfile and rebuild using `npm ci --ignore-scripts --prefix reporting` and `npm run build --prefix reporting` from the repository root. The reporting build uses one local React instance even when the web application also has dependencies installed. Check the browser console and the matching commit if the problem persists.

### Why Is a CI Check Missing or Cancelled?

Open [ARTEX 2.0 CI](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml) and compare the full commit hash. A newer push to the same branch or pull request can cancel a superseded run. On a new fork, review the workflows and confirm GitHub Actions is enabled. A green preview health check alone does not verify administrator setup.

### What if the Installation Check Stops Early?

Check Docker Engine, Linux container mode, Compose v2, Node 24, disk space and access to dependency registries. If the database starts but reporting fails, check that Docker can mount temporary files and that both container users can read them. If the test was forcibly interrupted, use `docker compose ls -a` to identify the random `artexqa` projects. Confirm the exact test project and its volume before cleanup. Never remove a real reporting volume to retry a check. Keep passwords, setup codes and cookies out of bug reports.

### Why Do Some Server Tests Skip?

A regular server test process cannot check every Linux ownership change. The permissions step repeats the applicable cases in a restricted container. The child-process helper runs through its parent. Two opt-in integrations require an external model or live sandbox. Open the run summary for counts and the failed step log for the test name. An unexpected top-level skip fails the isolated suite. Check [How to Read Skips](reporting-verification.md#how-to-read-skips) and reproduce the same suite with disposable data before changing the test environment.

### Can the Panel Browser Check Pass While My Installation Fails?

Yes. It uses loopback, an empty database and real account routes. It does not exercise your HTTPS origin, full runtime image, existing records or external services. Check the exact failed component first. Avoid deleting a database, sharing a setup code or granting extra container privileges as a troubleshooting step.

### Why Is Browser Compatibility Still Installing Packages?

Check the step name. Install Browser System Dependencies uses the Ubuntu package mirror. Install Chromium, Firefox and WebKit downloads the engines. No reporting assertion has run until Verify the Reporting Interface in Three Browsers begins. Check the last log entry and any download errors. A slow mirror does not indicate an application failure. After a timeout, confirm the service has recovered and rerun the affected checks for the same revision.

### What Does a Contrast Review Mean?

Some Finding Review labels start outside the visible part of the evidence list. The accessibility check scrolls these labels into view and checks their contrast again. A violation fails the job. A remaining manual review means the check could not confirm the result. Inspect that label at desktop and mobile widths. Human accessibility testing is still required.

### Check a Running Installation

Run these from the root of your ARTEX 2.0 checkout. Use the same Compose file and project name that started the installation. For managed mode, use `compose.reporting-managed.yml` and set `REPORTING_SECRETS_DIR` in this shell first.

```sh
docker version
docker compose version
docker compose -f compose.reporting.yml config --quiet
docker compose -f compose.reporting.yml ps
docker compose -f compose.reporting.yml logs --tail 60 reports
docker compose -f compose.reporting.yml exec -T reports /reporting -check
```

A healthy service exits the last command with code 0. From the Docker host, `GET http://127.0.0.1:8789/ready` returns HTTP 204 with an empty body on the default port. Check the HTTP status, not the page content.

## Installation and Startup

| Symptom | What to Check | Recovery |
| --- | --- | --- |
| Cannot connect to the Docker daemon | Does `docker version` show a Server section? | Start the engine, switch to Linux containers and check the active Docker context. |
| Compose file missing | Check the checkout root and branch. | Use the revision containing `compose.reporting.yml`. The standalone service has its own Compose files. |
| Unknown flag `--wait` | Check `docker compose up --help`. | Update Compose or run `up -d --build` and monitor `ps` until healthy. |
| Port already allocated | Check whether another reporting project is bound to 8789. | Stop that preview, or set `ARTEX_REPORT_PORT` to a free port, recreate and use the new URL. |
| Build stalls or fails while pulling packages | Inspect the first failing build stage. | Verify approved access to Docker Hub, the npm registry and the Go module proxy. Check proxy certificates and free disk space. Keep certificate checks enabled. |
| Container is healthy but the page is blank | Check the response for `/app.js` and `/app.css`. | Serve the site at the origin root, enable JavaScript and refresh after updating all files together. |
| `exec: sh: not found` | The reporting image contains no shell. | Use `/reporting -check`, Compose logs and the host browser. Run database utilities in the database service. |
| Another machine cannot reach the site | The published port binds to loopback. | Keep preview local. For named users, use the managed setup with an HTTPS proxy on the Docker host. |

## Accounts and Database

| Symptom | Likely Cause | Recovery |
| --- | --- | --- |
| Compose requests `REPORTING_SECRETS_DIR` | Missing environment variable in the active shell | Set the absolute directory path. Verify all four files exist and the container users can read their mounted copies. |
| `Existing database needs a logical restore` | The cluster predates the new image or initialization did not complete | Stop. Keep the original volume and use [Database Migration](reporting-database-migration.md). Never create a marker manually. |
| Local database image missing or build fails | The reporting archive excludes the database. Registry or Alpine mirrors may be unavailable. | From the matching checkout with `REPORTING_SECRETS_DIR` set, run `docker compose -f compose.reporting-managed.yml build --no-cache database`. Check network, time, disk and signed package availability. Keep signature and minimum version checks enabled. |
| Reporting database unavailable | Failed initialization, mismatched password, or unexpected schema | Inspect `logs --tail 60 database`. Run `exec -T database pg_isready -U reports -d reports`. Restore the original password file or follow an approved database rotation procedure. An existing volume retains its original database credentials. |
| Local account setup failed | Invalid JSON, missing or expired setup verifier or incompatible binding | Verify the four [managed files](../reporting/README.md#2-prepare-four-files-outside-the-repository), container paths, exact HTTPS origin, workspace and retention limits. Check the files as the intended container user. Avoid printing secrets. |
| Existing volume was enrolled with external accounts | An older deployment has a different workspace binding | Stop writes and preserve the original volume. Verify an isolated backup and follow the [planned account transition](local-accounts.md). Never remove the binding to force startup. |
| HTTP 403 before sign-in | Host or protocol differs from the configured origin | Use the public HTTPS URL. Preserve the exact Host and overwrite X-Forwarded-Proto at the trusted proxy. Do not browse the managed API through the raw loopback address. |
| A migration reports “relation already exists” or SQLSTATE `42P07` | The schema may disagree with recorded migration history | Stop writes and preserve a backup. Confirm the database, application revision and migration history on a separate copy. Do not delete tables, reset migration history or edit published SQL. The [test fixture correction](reporting-verification.md#database-upgrade-checks) applies only to disposable tests. |
| Records disappear after restart | Preview was used, a different project volume was mounted or retention elapsed | Check the installation mode, Compose project name, volume and last change time. Stop writes before any recovery. Never delete a volume as a troubleshooting step. |

## Sign-In and Account Problems

### Why Is There No Sign In Button?

Quick Preview is a local, in-memory demonstration with no accounts or persistent database. To create users, run [Managed Docker](../reporting/README.md#managed-docker) and open its public HTTPS origin. In integrated mode, check that the API can read the protected configuration selected by `ARTEX_ENTERPRISE_CONFIG`.

### How Do I Sign In for the First Time?

The first account on a fresh managed workspace is `admin`. Enter the one-hour Setup Code generated by the installer, choose a new password, confirm it and select Set Up Administrator. If the code is lost or expired, follow [Expired or Lost Setup Code](local-accounts.md#expired-or-lost-setup-code). The verifier file cannot be used as the code. Other accounts receive a temporary password from an Administrator and use Set Your Password at first sign-in or after a reset. There is no public registration.

### Why Is a Username or Password Rejected?

- Usernames use 3 to 64 ASCII characters, start with a letter and may include digits, dots, underscores and hyphens. They are normalized to lowercase. A disabled account retains its username.
- Passwords require at least 15 Unicode characters and at most 72 UTF-8 bytes. Some characters occupy more than one byte. Avoid control characters and all-whitespace values. Check that both password fields match. Use a different value from the temporary password.
- Five consecutive failed sign-ins pause access for 15 minutes. Wait before retrying or ask another Administrator to check the account. Stop repeated attempts if the service returns HTTP 429.
- A disabled account must be enabled before use. A password reset alone does not enable it. Check that the intended role is assigned.

### How Do I Recover Access?

A different Administrator can open Manage Accounts, select the affected username and choose Reset Password. Send the new temporary password privately. The reset ends current sessions and clears a sign-in pause. A user who knows the current password can choose Change Password, then Save Password and sign in again.

If the only Administrator is unavailable, follow the [account recovery guide](local-accounts.md). Changing the verifier file cannot reset an existing account. Preserve the volume and a verified backup. Do not delete user records or initialize a new database over the old one.

### Why Does the Browser Return to Sign In?

The managed session expires after 30 minutes. A password reset, password change, role update, disablement or Revoke Sessions can end access earlier. Check that the browser accepts secure cookies, that the URL matches the configured HTTPS origin and that the proxy preserves Host, Origin and cookies. Never send anyone a session cookie. Sign in again and reload the saved revision. Unsaved edits are not stored automatically.

### Why Can I Manage Accounts but Cannot Open Reports?

The Administrator manages users. Reviewers write reports and independent Publishers approve them. Use separate named accounts for those roles. Changing an author's role does not make that person an independent reviewer of their own work.

## Review and Export

### Why Is Save Draft Missing?

Local Preview holds a fictional example and edits in the current tab only. In managed mode, sign in as a Reviewer. A submitted or approved record must be reopened before it can be edited.

### Why Is Submission Disabled?

Read the checklist in Finding Review. Complete every finding, link visible evidence and check each objective in Engagement Brief. Include the source, sanitized draft, explanation and reviewer decision for AI-assisted content. Save and check the attestation. A handover must have both fields completed and a different account’s acceptance. Reload the record after acceptance. The last saving Reviewer submits the record.

### Why Are Service Coverage and Multiple Responses Missing?

Confirm that your image and browser use the same revision. The Infrastructure & OT Example button is available in Local Preview. Original records use the legacy format. Choose Upgrade Draft in Engagement Brief on an editable record. Saving converts the draft permanently and requires review of each event before publication. Read the [upgrade guide](../reporting/README.md#upgrading-existing-reports) first.

### Why Did a Citation or Response Disappear From the Client Report?

Review Include in Client Report for the event. Editing a published field clears this selection. The report excludes responses with no included records and omits private citations. Check Client Evidence in Joint Debrief. Review the alias and summary before selecting an event again.

### Why Is a Safety Decision Unavailable?

An OT or Facilities objective adds the operational review. All such objectives must be Observed before impact can be confirmed. A confirmation requires the owner's approval reference. Preserve the actual evidence basis even when it limits the conclusion.

### Why Did a Retest Return to Pending Validation?

Closure needs Comparable scope and a published record distinct from the initial supporting evidence. Check changed visibility, removed citations and scope changes. Document any unresolved difference in Decision Rationale. See [Remediation and Retest](assessment-review.md#remediation-and-retest).

### Why Is the Notification Time Unverified?

Check the record types and UTC timestamps. The response timeline requires an Alert Created record and the corresponding endpoint. General observations and the exercise end time do not establish alert closure.

### Why Is Approval Missing?

Use a Publisher who never edited the engagement. Changing a contributor’s role later does not remove the separation check. The current revision must be submitted and the Publisher must independently attest.

### What Does a Version Conflict Mean?

Another change reached the server first. Stop editing, coordinate with the other reviewer and preserve any necessary notes in your approved internal process. Reload Record fetches the current revision and discards unsaved changes after confirmation. Recheck every claim before resubmitting.

### Why Is Print Blank or Download Unavailable?

Use Print Full Report from an approved record in a Publisher session. Printing the internal screen directly is intentionally suppressed. Check the browser’s download controls, the current revision and session expiry. Reload after an approval or a return. A reopened report needs fresh approval.

### Does the App Contact an AI Provider?

The reporting screens compare reviewer-supplied wording with the proposed client statement. Six local checks explain scope, timing, evidence, operational impact, publication and retest concerns. No model request is made. These checks cannot verify a claim or guarantee redaction.

### What Should I Include When Reporting a Problem?

Include the commit, installation mode, OS, Docker and Compose versions, affected workspace screen, approximate UTC time, HTTP status and redacted error. Reproduce with fictional records if possible. Exclude passwords, bootstrap files, cookies, account and workspace identifiers, client reports, evidence, private notes and unredacted logs. Follow the [security reporting policy](../SECURITY.md) for sensitive issues.
