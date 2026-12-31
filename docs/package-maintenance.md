# Package Maintenance

Use this guide to review dependency changes, check a database image and plan a rollback. The guide runs no commands and reads no credentials. Run the relevant commands yourself in a disposable checkout or a maintenance shell. Examples use a POSIX shell from the repository root unless marked PowerShell. Follow the change process for the system you own.

## Start Here

[artex-install-status-begin]: #

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit. [Installation FAQ](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/reporting-faq.md#installation-faq)

[artex-install-status-end]: #

Keep secrets and backups outside the checkout. Docker privacy checks use synthetic files and cannot identify every sensitive filename. Review the [installation scope](https://github.com/slackspac3/ARTEX-2.0/blob/main/INSTALL.md#installation-scope) before updating a component.

The reporting-only Docker option has been withdrawn. CI publishes a dependency audit, a coverage report and a Linux x86-64 panel recovery kit. The database checks use isolated test builds. Preserve any existing standalone workspace and use the [legacy recovery guide](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/reporting-database-migration.md) before changing its storage.

After an update, confirm that a changed provider or sync destination requires fresh credentials. Check notification destinations with synthetic data. A redirect to a different origin must stop delivery. Follow [Panel Password Recovery](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/local-accounts.md#panel-password-recovery) for the local ARTEX account. Use Manage Accounts for Assurance Center. See [Evidence Signatures](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/vulnerability-traffic-evidence.md#detached-signatures) for trusted evidence exports.

| When | Owner | Check |
| --- | --- | --- |
| On each change | Maintainer | Review the diff, dependency sources, checksums, build results and rollback plan. |
| Weekly | Maintainer | Review dependency alerts, base digests, vendor support dates, registry availability and open exceptions. |
| Monthly | Administrator | Rehearse recovery with synthetic data, verify deployed versions and check local OS and Docker support. |
| On a critical advisory | Security Lead | Identify affected installations promptly, contain exposure, prioritize a patched candidate and verify it before reopening access. |

Treat this cadence as a starting point. Shorten it for internet-facing or regulated systems. Assign an owner and deadline to every deferred finding. Do not paste passwords, private dumps, environment files, customer records or access tokens into tickets or logs.

```sh
git status --short
git rev-parse HEAD
docker version
docker compose version
docker compose ls -a
docker image ls --digests
```

Record the deployed commit, image IDs, CPU architecture, Compose project, database major version and backup location. Stop if local changes, ownership or the source revision are unclear. Use [Docker's installation guide](https://docs.docker.com/engine/install/) for host-specific updates. Apply operating system and Docker updates through your approved repositories and test after restarting the engine.

Before accepting an upgrade, review [Device Sessions](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/device-sessions.md) and [Model Timings](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/model-telemetry.md). Plan for the history index on large databases and verify a backup restore in isolation. Earlier unbound model timings stay outside a managed workspace. Test sign-out with two disposable sessions before returning the panel to service.

## Review Updates and Advisories

Fetch the fork's metadata without changing your checkout. Verify the remote locally before fetching. It should identify `slackspac3/ARTEX-2.0`. Keep any authenticated URL private. Review the candidate commit and its matching [Actions run](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml). Pin the exact tested revision for deployment.

```sh
git fetch origin main
git log --oneline HEAD..origin/main
git diff --stat HEAD origin/main
git diff HEAD origin/main -- .github/ci .github/workflows reporting/postgres
git rev-parse origin/main
```

Check [Dependabot alerts](https://github.com/slackspac3/ARTEX-2.0/security/dependabot), [GitHub Advisory Database](https://github.com/advisories), [CISA Known Exploited Vulnerabilities](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) and [Alpine security data](https://security.alpinelinux.org/). Access to repository alerts depends on permissions. A missing alert is inconclusive. Review each package's affected range, provenance, actual reachability and fixed versions.

Open the run's `dependency-audit-1` artifact for attempt 1. Use the attempt that produced the audit. A partial rerun may reuse the successful audit from an earlier attempt at the same commit. Check `revision`, `scanner`, `manifests`, `severity`, `findings` and `databases` in `advisories.json`. A missing package inventory or a failed scan is a failed check. Investigate the failed job before trusting a dashboard. Critical and high matches fail the audit. Lower severity and unknown findings still need triage.

## Weekly Upstream Review

Review the [maintenance queue](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/upstream-review.yml) every Monday and follow the [review procedure](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/upstream-maintenance.md). Keep unresolved controls in the register. A changed count does not install an update or approve a merge.

## Verify Downloads

Two Actions downloads contain evidence for a particular run. `dependency-audit-<attempt>` contains the dependency review and `testing-coverage-<attempt>` contains the readiness dashboard. The separate `panel-recovery-linux-amd64-<attempt>` ZIP contains an executable. Use only a reviewed main push for [Panel Recovery](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/local-accounts.md#recovery-on-a-host-without-go). No ZIP contains an application installer. The workflow does not publish a [GitHub Release](https://github.com/slackspac3/ARTEX-2.0/releases) or a [registry package](https://github.com/users/slackspac3/packages?repo_name=ARTEX-2.0).

Before extraction, use Python 3.10 or later from a trusted checkout. Replace `PATH_TO_ZIP` with the download path, `REVIEWED_COMMIT` with the full 40-character commit SHA and `ZIP_DIGEST` with the SHA-256 digest of that ZIP from the matching Actions run and attempt. Do not take the expected digest from the file you are checking. On Windows use `py -3` in place of `python3`.

```sh
python3 -B scripts/verify_ci_download.py "PATH_TO_ZIP" --revision REVIEWED_COMMIT --sha256 ZIP_DIGEST --kind dependency-audit
```

Set `--kind` to `dependency-audit`, `testing-coverage` or `panel-recovery-linux-amd64`. Omit the attempt suffix. The tool checks the digest, file list, internal checksums and revision offline without extracting or running files. Exit 0 means the integrity checks passed. Exit 1 signals a verification failure and exit 2 indicates invalid arguments. Stop on any failure.

Extract each verified ZIP into its own empty directory. Keep the commit, run and originating attempt with each download. In that directory, verify the individual files against the supplied manifest.

```sh
sha256sum -c SHA256SUMS
```

On Windows use this PowerShell check in the extracted directory.

```powershell
Get-Content -LiteralPath .\SHA256SUMS | ForEach-Object {
    if ($_ -notmatch '^([a-f0-9]{64})  ([a-zA-Z0-9][a-zA-Z0-9_.-]*)$') { throw "Unexpected manifest line" }
    $expected = $Matches[1]
    $actual = (Get-FileHash -LiteralPath $Matches[2] -Algorithm SHA256 -ErrorAction Stop).Hash
    if ($actual -ne $expected) { throw "Checksum mismatch" }
}
```

Stop on any mismatch. A checksum cannot authenticate the publisher. Use only the intended repository and trusted run. See [Verify the Downloads](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/testing-coverage.md#verify-the-downloads).

## Protect Data Before Updating

Before rotating panel keys, read [Panel Key Rotation](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/OPS.md#panel-key-rotation). Check that the maintenance executable matches the database schema. A successful compatibility check leaves the keys unchanged. Verify rotation separately before closing an incident.

When reviewing a backup, distinguish a task archive from a complete copy of the database. Record any [archive omissions](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/task-archive-storage.md#archive-coverage) at handover. Review [AI Governance](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/ai-governance.md) and [Authorisation and Audit Review](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/authorization-audit-review.md) before changing retention settings or approvals. Check prior service permissions, exclusion holds and unmatched audit events after an upgrade or restore.

Schedule downtime, pause writers and retain the last accepted application and database images. Save a tested backup, the original configuration, workspace binding, project name and protected secret references outside the checkout. Record how to restore them. Never overwrite an older backup. Database dumps contain confidential information.

For an existing reporting database, arrange a logical backup with the database owner. Exclude active sessions. Compare the encrypted backup's digest against the independently recorded value and rehearse a restore in isolation. Never mix a legacy reporting database with the integrated panel or a CI project. See the [recovery checklist](https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/reporting-database-migration.md#verify-or-roll-back).

Use [Privacy Checks](https://github.com/slackspac3/ARTEX-2.0/blob/main/INSTALL.md#privacy-checks) to review the selected directory on supported POSIX systems. Replace `PRIVATE_DIRECTORY` with its path. The command reads metadata only. Review account ownership, inherited permissions and service access separately. Windows needs a manual review of Effective Access.

```sh
python3 -B scripts/check_private_files.py "PRIVATE_DIRECTORY"
```

## Patch PostgreSQL and BusyBox

The stock PostgreSQL 16.16 Alpine 3.25 image used `1.38.0-r9` for `busybox`, `busybox-binsh` and `ssl_client`. These were three package matches for [CVE-2026-124747](https://security.alpinelinux.org/vuln/CVE-2026-124747). Alpine records its fix in `1.38.0-r12`. The fork requires `1.38.0-r13` or later for all three and `krb5-libs` at least `1.22.5-r0`. Recheck current [Alpine support](https://alpinelinux.org/releases/) and [PostgreSQL supported versions](https://www.postgresql.org/support/versioning/) on every update. These minimums describe this revision.

Build an isolated database candidate from the shared patch stage. This command uses the pinned base and signed repositories. It does not start the application, access the deployed database or modify a volume. Use a unique tag for each review.

```sh
docker build --no-cache --target patched -t localhost/artex-postgres:review reporting/postgres
docker image inspect --format '{{.Id}}' localhost/artex-postgres:review
docker run --rm --network none --entrypoint postgres localhost/artex-postgres:review --version
docker run --rm --network none --entrypoint apk localhost/artex-postgres:review info -ve busybox busybox-binsh ssl_client krb5-libs
python3 -B .github/ci/check-postgres-runtime.py localhost/artex-postgres:review
```

The last command tests initialization, restart and reuse of a synthetic old Alpine 16.16 volume. It may download the original pinned fixture. Test containers have no network access. Do not mount live storage. The reporting fixture tests refusal of older unmarked clusters separately. For PostgreSQL major-version changes use a separate planned migration.

For the integrated database use the reviewed `patched` stage. The source Compose and standalone GHCR files build the database locally. The GHCR file uses an inline Dockerfile and needs Compose 2.17 or later with BuildKit. OrbStack reuses the base project's local image. The Helm default expects the patched local image preloaded on eligible nodes. Otherwise supply an approved private registry digest and corresponding pull policy. Review the actual running digest after a scheduled rollout. Existing containers keep their original filesystem until recreated.

### Check the Replacement Database

For an existing integrated database, review the configuration actually in use. Save the previous ID and tag before any change. Have the database owner verify the backup, isolated recovery rehearsal and scan before an approved replacement.

```sh
docker image inspect --format '{{.Id}}' localhost/artex-postgres:16.16-alpine3.25-r13
```

Check the actual tag and immutable image ID. If the configured tag differs from `localhost/artex-postgres:16.16-alpine3.25-r13`, inspect that tag too. Substitute the verified local tag for the review tag in the scan commands below. Restarting a container keeps its existing filesystem. Never attach a reporting volume to the integrated service.

### Check the Installed Version

For source Compose with the standard project settings, use the running service to verify the update. For the registry variant use its actual Compose filename. Compare the container image ID with the approved digest from `docker image inspect`.

```sh
docker compose -f docker-compose.yml exec -T postgres apk info -ve busybox busybox-binsh ssl_client krb5-libs
docker inspect --format '{{.Image}}' "$(docker compose -f docker-compose.yml ps -q postgres)"
```

## Scan and Verify Images

Use a verified [Trivy installation](https://trivy.dev/docs/latest/getting-started/installation/). Inspect the complete result before using the severity gate. The first command retains all severities. The second returns a nonzero exit status for high or critical matches. Do not suppress unfixed entries. Keep scan files in protected storage outside the source tree.

```sh
trivy --version
trivy image --image-src docker --scanners vuln --list-all-pkgs --format json --output ../database-review.json localhost/artex-postgres:review
trivy image --image-src docker --scanners vuln --severity HIGH,CRITICAL --exit-code 1 localhost/artex-postgres:review
```

Compare the candidate image ID with the one scanned. Validate that each expected package appears with the intended version. Review the scanner database timestamp. If a feed is unavailable or stale, restore connectivity and rescan. Do not treat a successful command with an empty inventory as a pass. [Trivy's Alpine coverage](https://trivy.dev/docs/latest/coverage/os/alpine/) excludes unfixed advisories. Source-built PostgreSQL needs a separate vendor check. Inspect untracked binaries, other platforms and other container images independently.

## Update JavaScript Dependencies

Use the repository's supported Node and npm versions. In an isolated branch check the affected project, for example `reporting`. Include development dependencies when reviewing build risk. Check the registry's owner, release history and integrity fields. An outdated result is a review list and can return exit code 1. Only change the affected package and review its transitive changes.

```sh
node --version
npm --version
npm outdated --prefix reporting
npm audit --prefix reporting
npm ci --ignore-scripts --prefix reporting
npm run build --prefix reporting
```

For a reviewed compatible update replace `PACKAGE_NAME` with the package identified in the alert. Run in a scratch checkout. A clean install replaces the local `node_modules` directory. Keep the updated lockfile with its manifest. Review and approve major version changes separately.

```sh
npm update PACKAGE_NAME --package-lock-only --ignore-scripts --prefix reporting
git diff -- reporting/package.json reporting/package-lock.json
npm ci --ignore-scripts --prefix reporting
npm audit --audit-level=high --prefix reporting
npm run build --prefix reporting
```

Repeat the review for each affected lockfile, including `web` and `reporting/qa`. Use [npm update](https://docs.npmjs.com/cli/v11/commands/npm-update/) and [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/). Avoid force upgrades and unreviewed lifecycle scripts. Registry audits can disclose package names and versions, so use an approved registry.

## Review Go and Python Dependencies

For Go, verify existing module checksums and list proposed updates. Review [Go vulnerability guidance](https://go.dev/doc/security/vuln/) before using a trusted installation of `govulncheck`. This example limits reachability analysis to the reporting service. Keep module changes, `go.mod` and `go.sum` together.

```sh
go version
go mod verify
go list -m -u all
govulncheck ./cmd/reporting/...
go test -mod=readonly ./cmd/reporting/... ./internal/assurance ./internal/passwordstore
```

For an approved change replace `MODULE_PATH` and `VERSION` with a reviewed module and fixed release. Check the resulting diff and repeat verification and tests.

```sh
go get MODULE_PATH@VERSION
git diff -- go.mod go.sum
go mod verify
```

For Python, use a clean, disposable virtual environment. Review the package publisher and hashes for each supported target. Update pins and hashes together with the project's lock generator. The following read-only checks inventory the current environment and review lockfile changes. They cannot verify packages outside that environment.

```sh
python3 --version
python3 -m pip list --outdated
python3 -m pip check
git diff -- 'requirements*.lock' '*/requirements*.lock'
```

Use [pip secure installs](https://pip.pypa.io/en/stable/topics/secure-installs/) and retain hash enforcement. Keep the denied original `orjson` distribution out of the locked inputs. The two replacement wheels have a separate import and metadata test in CI. Never bypass a hash failure. Recollect the official digest and review the change before accepting a new artifact.

## Review Automation and Base Images

Review [Dependabot configuration](https://github.com/slackspac3/ARTEX-2.0/blob/main/.github/dependabot.yml) and permissions before accepting updates. Fork settings control whether scheduled update proposals run. Keep GitHub Actions pinned to reviewed commit SHAs. Verify the upstream repository, release and changelog before changing a pin. Check that permissions remain minimal and untrusted changes cannot read deployment secrets.

```sh
git diff -- .github/dependabot.yml .github/workflows .github/ci
docker buildx imagetools inspect postgres:16.16-alpine3.25
git diff -- reporting/postgres/Dockerfile docker-compose.ghcr.yml
python3 -B -m unittest discover -s .github/ci -p 'test_*.py'
python3 -B .github/ci/check-install-docs.py
python3 -B scripts/check-fork-guides.py
```

Compare the reviewed multi-platform index digest with the pinned base. Update the shared recipe and inline copy together. Keep the legacy fixture pinned for compatibility testing. Recheck minimum package versions, supported architectures, PostgreSQL version assertions and the local tag in Compose, Helm and the installer. Build without the layer cache and review the exact image inventory. Follow [Docker's build guidance](https://docs.docker.com/reference/cli/docker/compose/build/) and [GitHub's secure use reference](https://docs.github.com/en/actions/reference/security/secure-use).

## Validate and Roll Back

Rehearse changes with fictional data and a disposable Docker environment. The following reporting checks exercise setup, role controls, restart, recovery and the legacy volume guard.

```sh
node reporting/test-install.mjs
node reporting/test-install.mjs --recovery
node testing/release/postgres/migrate.mjs
```

The commands above exercise disposable reporting fixtures. They do not install a user-facing Docker option. For a real deployment, follow your authorized change procedure. Retain the previous configuration and an independent recovery copy. Verify application and database readiness, account access, role boundaries, audit events, a known approved report export and sign-out.

If checks fail, pause writes and preserve logs with secrets redacted. Keep the original project and volume. Restore the last accepted compatible images and configuration in an isolated environment. Reconcile any writes made since backup before switching back. Never remove volumes or edit migration checksums to force startup. Repeat the same acceptance checks after rollback.

Record the owner, change ticket, commit, image IDs, scanner and feed versions, advisory IDs, checksums, backup proof, verification results, exceptions and next review date. Keep an independent copy of the evidence before Actions artifacts expire.
