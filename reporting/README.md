# ARTEX 2.0 Reporting Installation Guide

[artex-install-status-begin]: #

`verified-reporting-<attempt>` · The Docker archive covers standalone reporting only. Full ARTEX 2.0 installation remains unverified. [Installation FAQ](../docs/reporting-faq.md#installation-faq)

[artex-install-status-end]: #

Before opening an archive, [verify the ZIP and signature](../docs/testing-coverage.md#verify-the-downloads). Review [Privacy Checks](../INSTALL.md#privacy-checks) for local file access and the [full installation limits](../INSTALL.md#outstanding-verification).

This guide covers one component. Managed reporting uses a separate PostgreSQL database. See [Installation Scope](../INSTALL.md#installation-scope) for the status of the full fork.

[Package Maintenance](../docs/package-maintenance.md) covers patch review, image verification, backups and rollback. Open Package Maintenance in the footer or Reporting Help. The guide and [Database Migration](../docs/reporting-database-migration.md) are available offline. The verified reporting archive is an Actions artifact. It does not include PostgreSQL.

The standalone image runs the six after-action reporting workspaces. Its OCI image title is `ARTEX 2.0 Reporting`. It includes a dedicated Go service and the same React editor as the integrated ARTEX 2.0 interface. It contains no task agents, workers, model runtime or execution tools.

[Fork Differences](../docs/fork-differences.md) · [Local Accounts](../docs/local-accounts.md) · [Repository Overview](https://github.com/slackspac3/ARTEX-2.0/blob/main/README.md) · [Change Log](https://github.com/slackspac3/ARTEX-2.0/blob/main/CHANGELOG.md)

[Workspace Walkthrough](../docs/red-team-workspaces.md) · [FAQ and Troubleshooting](../docs/reporting-faq.md) · [Acceptance Tests](../docs/reporting-verification.md)

[Infrastructure and OT Assessment Review](../docs/assessment-review.md) covers multi-response timing, service coverage, AI-assisted wording, publication and retests. Use a matching web and API version. Read [Upgrading Existing Reports](#upgrading-existing-reports) before updating a managed deployment.

## Choose an Option

| Option | Use It For | What You Need | Where Records Live |
| --- | --- | --- | --- |
| [Quick Preview](#quick-preview) | Explore the six screens using fictional data | Docker with Linux containers and Compose | Browser memory until reload or exit |
| [Managed Docker](#managed-docker) | Save engagements, review with a second person and export reports | Docker, a dedicated HTTPS origin, a local Administrator, a Reviewer and a separate Publisher | Dedicated PostgreSQL 16 volume |
| [Integrated Workspaces](#integrated-workspaces) | Use the reporting screens in an existing installation of this fork | Matching web and API revisions | Existing installation database in managed mode |

Start with Quick Preview to check the experience. There are no default credentials or database in preview. Its records cannot be promoted into managed mode. Select one Compose file at a time. The two standalone projects use the same loopback port by default.

## Verify a Fresh Installation

With a full source checkout, Node 24 and Docker Compose, run `node reporting/test-install.mjs` from the repository root. It builds a separate image and checks both preview and managed reporting using temporary credentials and a new database. It verifies independent approval, rejects stale or unauthorized actions, compares the released JSON to a public fixture, recreates the services and checks the report and history again. See [Fresh Installation Check](../docs/reporting-verification.md#fresh-installation-check) and [Coverage and Limitations](../docs/reporting-verification.md#coverage-and-limitations). For a prebuilt archive, use the preview steps below.

## Quick Preview

### 1. Check Prerequisites

Use a recent Docker Engine or Docker Desktop with Linux containers and the Compose plugin. Check that `docker version` shows both Client and Server, and that `docker compose version` succeeds. A first build needs network access to obtain the Node and Go builder images and the dependencies pinned in the lockfiles. Host installations of Node, Go and PostgreSQL are unnecessary.

Run the following commands from the checkout root, the directory containing `compose.reporting.yml`. If you already have this revision, skip cloning.

```sh
git clone --branch main --single-branch https://github.com/slackspac3/ARTEX-2.0.git artex-reporting
cd artex-reporting
docker compose -f compose.reporting.yml config --quiet
docker compose -f compose.reporting.yml up -d --build --wait
docker compose -f compose.reporting.yml ps
```

### 2. Check the Result

The footer opens Installation, Workspace Guide, Infrastructure and OT, FAQ and Troubleshooting, Local Accounts and Fork Differences from the image. Assurance Center and Verification are also available through those guides. These public help pages contain documentation only. External references require network access. Choose Infrastructure & OT Example to try Harbor Relay. In Joint Debrief, switching to Client Evidence removes the provisional facilities receipt from the calculation.

Open [Local Preview](http://127.0.0.1:8789/). Expect Red Team Log, the fictional Project Kestrel and six events. The response interval from E-03 to E-04 should be six minutes. For an independent service check, run the following command. It returns exit code zero when the service is ready.

```sh
docker compose -f compose.reporting.yml exec -T reports /reporting -check
```

The app binds to loopback. To change ports, set the variable in the current shell before starting Compose. In PowerShell, run `$env:ARTEX_REPORT_PORT = '8790'`. In Bash or Zsh, run `export ARTEX_REPORT_PORT=8790`. Recreate the service and open the matching port. Use the same setting for subsequent commands.

### 3. Stop the Preview

```sh
docker compose -f compose.reporting.yml down
```

### Use a Prebuilt Archive

For the [GitHub Actions archive](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/testing-coverage.md#verify-the-downloads), extract the verified reporting artifact into an empty directory. Use the [Release Readiness Dashboard](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/testing-coverage.md) to inspect the matching commit, audit findings and pending reviews. Verify its `SHA256SUMS` and the manifest attestation on main and version tags. The CycloneDX SBOM includes frontend lock entries and the linked Go modules. The image is a compressed Linux AMD64 tar file. Replace `REVISION` in the filename with the first 12 characters of the tested commit. Replace `IMAGE_TAG` with the complete `tag` value in `reporting-dependencies.json`, including the unique build suffix. The optional `ARTEX_PREVIEW_IMAGE` override sets the preview tag for an isolated installation check. The archive includes no accounts, database or Compose configuration.

```sh
docker image load -i artex-reporting-REVISION-linux-amd64.tar.gz
docker run --rm --name artex-reporting-preview --read-only --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1:8789:8080 IMAGE_TAG
```

Visit `http://127.0.0.1:8789/`. Stop the preview with Ctrl+C. For managed installation, use the matching checkout and the instructions below. An administrator-supplied archive may use a different tag. Check its own instructions before loading it.

If a trusted administrator supplied a Linux image archive tagged `artex-reporting:local`, verify its SHA-256 digest against the supplied manifest and check the architecture. Loading the archive sets that local tag. The following example uses the AMD64 archive and requires no checkout or build.

```sh
docker image load -i ARTEX-2.0-Reporting-linux-amd64.tar
docker run --rm --name artex-reporting-preview --read-only --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1:8789:8080 artex-reporting:local
```

Open the same preview URL. Press Ctrl+C in the terminal to stop. For a different architecture, use the source build. No registry publication is required.

## Managed Docker

Upgrading from Debian `postgres:16` requires a [logical migration to a fresh project](../docs/reporting-database-migration.md). Read the procedure before starting the new service. Keep the original cluster intact. This section covers a new installation.

### 1. Prepare a Managed Workspace

Use a dedicated Docker host or a host with trusted local users. The application listens on HTTP behind a TLS reverse proxy. Bind the service to loopback and run the proxy on the same host. Only the proxy should have access to the reporting listener. Serve the site at the root of its own origin. The service trusts the proxy’s forwarded protocol header.

Use a new database for a fresh installation. If an existing database is bound to an earlier external identity service, stop here and follow the [account transition guide](../docs/local-accounts.md). A verified backup and isolated migration rehearsal are essential. Starting a new image never converts accounts automatically.

The standalone service provides local account management, reporting and documentation. It omits the original panel and Assurance Center summary and audit screens. Use a separate installation, HTTPS origin, secret directory and volume for each independent workspace.

### 2. Prepare Four Files Outside the Repository

Use a protected directory with an absolute path. Store UTF-8 text without a byte order mark. Restrict the host directory to the deployment account. Docker must be able to mount the files, and the intended container users must be able to read them. The reports process runs as UID 65532. The database service reads the two database files as its PostgreSQL user. Use appropriate file ownership or ACLs. Do not commit the directory or print secret contents into logs.

| File | Contents | Mounted In |
| --- | --- | --- |
| `postgres_admin` | A fresh random database bootstrap password | Database only |
| `database_password` | A different random password for the restricted reports role | Database and reports |
| `bootstrap_verifier` | Generated one-hour setup verifier for the first local Administrator | Reports only |
| `accounts.json` | Workspace, origin, bootstrap path and retention settings | Reports only |

Generate independent database passwords of at least 24 characters each in a password manager. Use single-line values without surrounding whitespace. Store the passwords securely for recovery. On first boot, PostgreSQL runs [init.sql](init.sql) to create the application role. Changing the file later does not rotate the database password.

Prepare the two database files and the JSON configuration first. Generate the fourth file in [Start and Verify](#4-start-and-verify) just before launching the service. Keep password values and codes out of the JSON file.

Save the following as `accounts.json`. Replace the workspace and origin. Keep the container path as shown. The HTTPS origin must match the browser exactly with no trailing slash or path. The workspace begins with a lowercase letter and contains 2 to 40 lowercase letters, digits or hyphens. Review and audit periods range from 1 to 3,650 days. Audit retention must cover at least the review period.

```json
{
  "origin": "https://review.example",
  "workspace": "internal-review",
  "bootstrap_verifier_file": "/run/secrets/bootstrap_verifier",
  "review_retention_days": 90,
  "audit_retention_days": 365
}
```

### 3. Configure the Proxy

Use your existing certificate and TLS policy. The following location block is an example for an Nginx HTTPS virtual host on the same machine. Replace the port if needed. The configured origin must match the public host, including a nonstandard port. Preserve POST bodies, cookies and the Origin header. Do not cache responses.

```nginx
location / {
    proxy_pass http://127.0.0.1:8789;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_cache off;
    client_max_body_size 2m;
}
```

The private Compose network carries the database connection without TLS. Do not publish the database port or attach unrelated containers to that network. Managed sign-in uses the local account database and requires no outbound identity requests.

### 4. Start and Verify

Stop the preview first or choose another port. Set the directory path for your operating system in the shell that will run Compose.

PowerShell example

```powershell
$env:REPORTING_SECRETS_DIR = 'C:/Secure/ARTEX-Reporting'
```

Bash or Zsh example

```sh
export REPORTING_SECRETS_DIR=/srv/secrets/artex-reporting
```

For a new workspace, build this fork’s reporting image from the checkout root. Skip the build if you loaded the matching image from the offline package.

```sh
docker build -f reporting/Dockerfile -t artex-reporting:local .
```

Run the setup command once in a private terminal. Replace `internal-review` with the exact workspace in `accounts.json`. The offline command writes a verifier in the protected host directory and prints one random code to that terminal. It refuses to overwrite an existing file. Do not use a shared terminal, CI log or recorded session. Only the code belongs in the setup screen. Keep the directory private and ensure UID 65532 can read the verifier through the mount.

PowerShell on Docker Desktop

```powershell
docker run --rm --network none --read-only --log-driver none --mount "type=bind,source=$env:REPORTING_SECRETS_DIR,target=/setup" artex-reporting:local -setup-admin /setup/bootstrap_verifier -workspace internal-review
```

Bash or Zsh on Linux

```sh
docker run --rm --network none --read-only --log-driver none --user "$(id -u):$(id -g)" --mount "type=bind,source=$REPORTING_SECRETS_DIR,target=/setup" artex-reporting:local -setup-admin /setup/bootstrap_verifier -workspace internal-review
```

The code expires after one hour. If it expires before setup is complete, see [First Administrator](../docs/local-accounts.md#first-administrator). Skip generation on a normal restart or upgrade. With the application image and all four files ready, run the following from the matching source checkout. The signed reporting archive excludes PostgreSQL. The database build needs access to the pinned official base and the Alpine package repositories. It applies signed updates without the build cache. See [Dependency Remediation](../docs/dependency-remediation.md) for versions and scope. A normal restart can reuse the verified local database image.

```sh
docker compose -f compose.reporting-managed.yml config --quiet
docker compose -f compose.reporting-managed.yml build --no-cache database
docker compose -f compose.reporting-managed.yml up -d --no-build --wait
docker compose -f compose.reporting-managed.yml ps
docker compose -f compose.reporting-managed.yml exec -T reports /reporting -check
```

Both services should show healthy. The readiness check verifies the workspace binding and reporting tables. It does not sign in or validate the HTTPS proxy.

1. Open the configured HTTPS URL. A fresh workspace shows Set Up Administrator. Enter the one-time value from the installation terminal in Setup Code. The username is `admin`.
2. Choose a permanent password of at least 15 Unicode characters and at most 72 UTF-8 bytes. Confirm it and select Set Up Administrator. Sign out and back in as `admin`. The code cannot be reused.
3. Clear the contents of `bootstrap_verifier` after setup and keep the empty file mounted for Compose. Restart the deployment and verify that sign-in still works. Replacing this file cannot reset an enrolled account.
4. In Manage Accounts, use Create Account to add a Reviewer and an independent Publisher. Give each person a unique temporary password through an approved private channel. Each person sets their own password at first sign-in. Set up a second Administrator for recovery.
5. Confirm that the Administrator cannot open engagement content. Run the [approval and export checks](../docs/reporting-verification.md#acceptance-checklist) with fictional records before admitting client data.

See [Manage Accounts](../docs/assurance-center.md#manage-accounts) for reset, role changes, disablement and session revocation. Use the [FAQ](../docs/reporting-faq.md#sign-in-and-account-problems) if sign-in fails.

### 5. Update, Back Up and Recover

The [recovery check](../docs/reporting-verification.md#database-upgrade-checks) restores synthetic data to a second PostgreSQL 16 installation. It excludes active session rows. Rehearse your own recovery separately, including configuration, secrets, retention and the approved backup location.

Record the commit, image ID, Compose project name, secret references and volume name before updating. Include account data and protect the backup as credential material. Keep the same project and volume across restarts of an existing Alpine installation. For a legacy Debian volume follow the [migration procedure](../docs/reporting-database-migration.md) instead. Back up the database to an approved encrypted location outside the checkout. Exclude application sessions. The following example uses a temporary file inside the database container so binary output is preserved in Windows shells. Replace the destination path before running it.

```sh
docker compose -f compose.reporting-managed.yml exec -T database pg_dump -U postgres -d reports -Fc --exclude-table-data=assurance_sessions -f /tmp/reports.dump
docker compose -f compose.reporting-managed.yml cp database:/tmp/reports.dump /secure-backups/reports.dump
```

Verify the copied archive and test the restore before securely removing the temporary copy from the container. Protect the archive as strictly as the source database. For recovery, use an isolated fresh project, a fresh volume, the matching image and the same workspace identity. Build the database image as in [Start and Verify](#4-start-and-verify). Start only the database with `docker compose -p artex-restored -f compose.reporting-managed.yml up -d --no-build --wait database`. Substitute a fresh project name and keep it on every subsequent command. Copy the archive into that new database container, then run `pg_restore --single-transaction --exit-on-error -U postgres -d reports /tmp/reports.dump` there. Keep the original volume untouched. Verify row counts, binding and zero restored sessions before starting reports. Do not restore an archive over an initialized reporting schema.

Before restoring access, check for accounts disabled or reset since the backup. Reapply necessary account restrictions while isolated. Verify sign-in, session revocation and approval with separate users.

After a tested backup, use a reviewed revision and repeat the start commands. The standalone service checks the migration checksums. If it rejects the schema, stop and return to the matching image and backup. Never edit the checksum table to force a start. Use `docker compose -f compose.reporting-managed.yml down` to stop while retaining data. Do not use volume removal flags for a normal update.

## Upgrading Existing Reports

Account migration and report upgrades are separate. For an earlier external binding, use the [local account transition procedure](../docs/local-accounts.md) on an isolated copy first. The following steps apply to a deployment that already uses manual local accounts.

1. Take and verify a backup before the change. Retain the matching previous application image and configuration. Stop writes while replacing the application.
2. For an older Debian database, complete the [database migration](../docs/reporting-database-migration.md) first. For subsequent updates, retain the resulting Compose project, secret files, volume and binding. Rebuild the reporting service from the selected revision with `docker compose -f compose.reporting-managed.yml up -d --build --wait`. For an integrated deployment, update the web and API together. Refresh all open browser sessions.
3. Confirm that an existing approved report still opens and that a new draft offers Service Coverage. Original records remain in the single-timeline format. Conversion occurs only when a Reviewer selects Upgrade Draft and saves. All converted evidence starts internal.
4. Version 2 report content uses the existing JSONB column with a new record shape. Managed local accounts require the separate `assurance_accounts.sql` migration. Older services cannot interpret the new layout. Never mix service versions against one database. To roll back, restore the verified pre-upgrade backup into a separate volume and start its matching application. Coordinate any later writes before switching back.

## Integrated Workspaces

For an existing ARTEX 2.0 panel installation, use a matching web and API build from this revision. The normal migration runner applies `db/migrations/assurance_governance.sql`, `db/migrations/engagement_reports.sql` and `db/migrations/assurance_accounts.sql`. No second Compose project is required. Open Assurance Center → Red Team Workspaces, or `/assurance/engagements/` after sign-in. The shared account has an in-memory preview. Follow the [manual account setup](../docs/assurance-center.md#manual-accounts) to enable managed review.

Standalone and integrated installations have separate databases and session contexts. Do not point either at the other’s volume. Neither option transfers data automatically.
