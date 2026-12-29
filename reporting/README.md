# ARTEX Reporting Installation Guide

This image runs the six after-action reporting workspaces. It includes a dedicated Go service and the same React editor as the integrated ARTEX interface. It contains no task agents, workers, model runtime or execution tools.

[Workspace Walkthrough](../docs/red-team-workspaces.md) · [FAQ and Troubleshooting](../docs/reporting-faq.md) · [Acceptance Tests](../docs/reporting-verification.md)

[Infrastructure and OT Assessment Review](../docs/assessment-review.md) covers multi-response timing, service coverage, AI-assisted wording, publication and retests. Use a matching web and API version. Read [Upgrading Existing Reports](#upgrading-existing-reports) before updating a managed deployment.

## Choose an Option

| Option | Use It For | What You Need | Where Records Live |
| --- | --- | --- | --- |
| [Quick Preview](#quick-preview) | Explore the six screens using fictional data | Docker with Linux containers and Compose | Browser memory until reload or exit |
| [Managed Docker](#managed-docker) | Save engagements, review with a second person and export reports | Docker, a dedicated HTTPS origin, Entra applications and two named users | Dedicated PostgreSQL 16 volume |
| [Integrated Workspaces](#integrated-workspaces) | Use the reporting screens in an existing installation of this fork | Matching web and API revisions | Existing installation database in managed mode |

Start with Quick Preview to check the experience. There are no default credentials or database in preview. Its records cannot be promoted into managed mode. Select one Compose file at a time. The two standalone projects use the same loopback port by default.

## Quick Preview

### 1. Check Prerequisites

Use a recent Docker Engine or Docker Desktop with Linux containers and the Compose plugin. Check that `docker version` shows both Client and Server, and that `docker compose version` succeeds. A first build needs network access to obtain the Node and Go builder images and the dependencies pinned in the lockfiles. Host installations of Node, Go and PostgreSQL are unnecessary.

Run the following commands from the checkout root, the directory containing `compose.reporting.yml`. If you already have this revision, skip cloning.

```sh
git clone --branch codex/assessment-review --single-branch https://github.com/slackspac3/ARTEX-2.0.git artex-reporting
cd artex-reporting
docker compose -f compose.reporting.yml config --quiet
docker compose -f compose.reporting.yml up -d --build --wait
docker compose -f compose.reporting.yml ps
```

### 2. Check the Result

The footer opens the installation guide, workspace walkthrough, assessment guide and FAQ from the image. The help pages are public and contain documentation only. External references still require network access. Once the page loads, choose Infrastructure & OT Example to try Harbor Relay. In Joint Debrief, switching to Client Evidence removes the provisional facilities receipt from the calculation.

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

If a trusted administrator supplied a Linux image archive tagged `artex-reporting:local`, verify its SHA-256 digest against the supplied manifest and check the architecture. Loading the archive sets that local tag. The following example uses the AMD64 archive and requires no checkout or build.

```sh
docker image load -i ARTEX-Reporting-linux-amd64.tar
docker run --rm --name artex-reporting-preview --read-only --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1:8789:8080 artex-reporting:local
```

Open the same preview URL. Press Ctrl+C in the terminal to stop. For a different architecture, use the source build. No registry publication is required.

## Managed Docker

### 1. Prepare the Identity Boundary

Use a dedicated Docker host or a host with trusted local users. The application listens on HTTP behind a TLS reverse proxy. Bind the service to loopback and run the proxy on the same host. Only the proxy should have access to the reporting listener. Serve the site at the root of its own origin. The service trusts the proxy’s forwarded protocol header.

Follow the [Entra identity prerequisites](../docs/assurance-center.md#identity-prerequisites). Register the web callback at `https://<your-host>/api/assurance/callback`. Use separate web and API registrations. Assign a Reviewer and an independent Publisher. For the example workspace below, the exact role values are `ARTEX.internal-review.Reviewer` and `ARTEX.internal-review.Publisher`. The roles belong to the API registration. Assign one matching role per account. Verify the authentication context with the tenant owner.

The standalone service exposes reporting and sign-in routes only. It does not serve the original panel or the Assurance Center summary and audit screens. Use a separate installation, identity configuration, secret directory and volume for each independent workspace.

### 2. Prepare Four Files Outside the Repository

Use a protected directory with an absolute path. Store UTF-8 text without a byte order mark. Restrict the host directory to the deployment account. Docker must be able to mount the files, and the intended container users must be able to read them. The reports process runs as UID 65532. The database service reads the two database files as its PostgreSQL user. Use appropriate file ownership or ACLs. Do not commit the directory or print secret contents into logs.

| File | Contents | Mounted In |
| --- | --- | --- |
| `postgres_admin` | A fresh random database bootstrap password | Database only |
| `database_password` | A different random password for the restricted reports role | Database and reports |
| `client_secret` | The web client’s actual secret value | Reports only |
| `enterprise.json` | The identity and retention settings below | Reports only |

Generate independent database passwords of at least 24 characters each in a password manager. Use single-line values without surrounding whitespace. Store the passwords securely for recovery. On first boot, PostgreSQL runs [init.sql](init.sql) to create the application role. Changing the file later does not rotate the database password.

Replace all example values in `enterprise.json` except the fixed container path to the credential. The HTTPS origin must have no trailing slash. IDs must be lowercase GUIDs. Review and audit periods are in days, from 1 to 3,650. Audit retention must cover at least the review period.

```json
{
  "tenant_id": "<tenant-guid>",
  "client_id": "<web-client-guid>",
  "api_id": "<api-guid>",
  "origin": "https://review.example",
  "workspace": "internal-review",
  "authentication_context": "c5",
  "client_secret_file": "/run/secrets/client_secret",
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

The private Compose network carries the database connection without TLS. Do not publish the database port or attach unrelated containers to that network. The service needs outbound HTTPS for Entra sign-in.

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

From the checkout root, run the following.

```sh
docker compose -f compose.reporting-managed.yml config --quiet
docker compose -f compose.reporting-managed.yml up -d --build --wait
docker compose -f compose.reporting-managed.yml ps
docker compose -f compose.reporting-managed.yml exec -T reports /reporting -check
```

Both services should show healthy. The readiness check verifies the workspace binding and reporting tables. It does not contact Entra. Open the configured public HTTPS URL. Expect Sign In With Microsoft. Test the [full approval and export flow](../docs/reporting-verification.md) with fictional data and two named accounts before admitting client information.

### 5. Update, Back Up and Recover

Record the commit, image ID, Compose project name, secret references and volume name before updating. Keep the same project and volume across restarts. Back up the database to an approved encrypted location outside the checkout. Exclude application sessions. The following example uses a temporary file inside the database container so binary output is preserved in Windows shells. Replace the destination path before running it.

```sh
docker compose -f compose.reporting-managed.yml exec -T database pg_dump -U postgres -d reports -Fc --exclude-table-data=assurance_sessions -f /tmp/reports.dump
docker compose -f compose.reporting-managed.yml cp database:/tmp/reports.dump /secure-backups/reports.dump
docker compose -f compose.reporting-managed.yml exec -T database rm /tmp/reports.dump
```

Verify the copied archive before removing the temporary copy. Protect the archive as strictly as the source database. For recovery, use an isolated fresh project, a fresh volume, the matching image and the same workspace identity. Start only the database with `docker compose -f compose.reporting-managed.yml up -d --wait database`. Copy the archive into that new database container, then run `pg_restore --single-transaction --exit-on-error -U postgres -d reports /tmp/reports.dump` there. Keep the original volume untouched. Verify row counts, binding and zero restored sessions before starting reports. Do not restore an archive over an initialized reporting schema.

After a tested backup, use a reviewed revision and repeat the start commands. The standalone service checks the two migration checksums. If it rejects the schema, stop and return to the matching image and backup. Never edit the checksum table to force a start. Use `docker compose -f compose.reporting-managed.yml down` to stop while retaining data. Do not use volume removal flags for a normal update.

## Upgrading Existing Reports

1. Take and verify a backup before the change. Retain the matching previous application image and configuration. Stop writes while replacing the application.
2. Use the same managed Compose project, secret files, volume and binding. Rebuild the reporting service from the selected revision with `docker compose -f compose.reporting-managed.yml up -d --build --wait`. For an integrated deployment, update the web and API together. Refresh all open browser sessions.
3. Confirm that an existing approved report still opens and that a new draft offers Service Coverage. Original records remain in the single-timeline format. Conversion occurs only when a Reviewer selects Upgrade Draft and saves. All converted evidence starts internal.
4. Version 2 uses the existing JSONB column with a new record shape. No additional SQL migration is needed for this update. Older services cannot interpret the new layout. Never mix service versions against one database. To roll back, restore the verified pre-upgrade backup into a separate volume and start its matching application. Coordinate any later writes before switching back.

## Integrated Workspaces

For an existing ARTEX installation, use a matching web and API build from this revision. The normal migration runner applies `db/migrations/engagement_reports.sql` alongside the existing governance schema. No second Compose project is required. Open Assurance Center → Red Team Workspaces, or `/assurance/engagements/` after sign-in. The shared account has an in-memory preview. Follow the [Assurance Center guide](../docs/assurance-center.md) to enable managed review.

Standalone and integrated installations have separate databases and session contexts. Do not point either at the other’s volume. Neither option transfers data automatically.
