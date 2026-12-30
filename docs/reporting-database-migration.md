# Managed Reporting Database Migration

Use this guide for standalone Managed Docker workspaces moving from the old Debian `postgres:16` image to the ARTEX 2.0 PostgreSQL 16.16 Alpine image. Quick Preview has no database. The integrated stack has a different database. For a new workspace, use [Start and Verify](../reporting/README.md#4-start-and-verify).

The database account IDs and locale implementations differ across images. Rebuild indexes by restoring a logical backup into a new volume. Starting the Alpine image against a previous cluster stops with `Existing database needs a logical restore`. Never create the marker by hand or change ownership of the old directory.

## Prepare the Change

1. Rehearse on an isolated copy. Confirm backup storage, disk space for two complete clusters, the downtime window and who can authorize switching back. Compare locale-sensitive sorting, unique indexes, extensions and custom roles on the copy. The commands assume the standard `reports` role owns the reporting objects. Stop for a database administrator's review if you use custom grants, extensions or additional schemas.
2. Keep the original checkout, project name, old image IDs, volume and secret files intact. Record the workspace binding and current counts for accounts, reports, audit events and migrations. Export an approved sample for a later comparison. A workspace using an older identity provider needs its own [account transition](local-accounts.md).
3. Prepare a separate checkout of the reviewed revision. Use a distinct, unused Compose project name for the destination. The examples use `artex-reporting-managed` as the original and `artex-restored` as the destination. Check `docker compose ls -a` and `docker volume ls` first. Replace both names and the backup path as appropriate. Preserve the destination project name on every later command, including routine updates.
4. Use the same workspace and origin, an independent protected copy of the secret directory and separate strong database and administrator passwords. Set `REPORTING_SECRETS_DIR` to the correct absolute path in each shell. Keep the empty post-enrollment `bootstrap_verifier` file. No new administrator setup is required.

## Take the Final Backup

Block incoming requests at the proxy. Run in the original checkout with the original project and settings. Confirm that all writers are stopped. Choose a new, access-controlled path on encrypted storage outside both checkouts. These commands preserve the binary archive in PowerShell as well as POSIX shells.

```sh
docker compose -p artex-reporting-managed -f compose.reporting-managed.yml stop reports
docker compose -p artex-reporting-managed -f compose.reporting-managed.yml exec -T database pg_dump -U reports -d reports -Fc --no-owner --no-privileges --exclude-table-data=public.assurance_sessions -f /tmp/transition.dump
docker compose -p artex-reporting-managed -f compose.reporting-managed.yml exec -T database sha256sum /tmp/transition.dump
docker compose -p artex-reporting-managed -f compose.reporting-managed.yml cp database:/tmp/transition.dump /secure-backups/transition.dump
```

Record the SHA-256 digest privately. Check the copied file with `sha256sum` or `Get-FileHash -Algorithm SHA256`. Stop on any error or mismatch. Keep the old database isolated and retain its volume. Treat the dump as confidential account and engagement data.

## Restore to a Fresh Project

From the new checkout, prepare the matching reporting image as described in [Start and Verify](../reporting/README.md#4-start-and-verify). Start only the database so it creates the restricted role before the application creates any tables.

```sh
docker compose -p artex-restored -f compose.reporting-managed.yml build --no-cache database
docker compose -p artex-restored -f compose.reporting-managed.yml up -d --no-build --wait database
docker compose -p artex-restored -f compose.reporting-managed.yml exec -T database psql -XAt -U reports -d reports -c "SELECT count(*) FROM pg_tables WHERE schemaname='public'"
docker compose -p artex-restored -f compose.reporting-managed.yml cp /secure-backups/transition.dump database:/tmp/transition.dump
docker compose -p artex-restored -f compose.reporting-managed.yml exec -T database sha256sum /tmp/transition.dump
```

The query must return `0`. Verify the digest again. Use only a trusted dump from your own database. Stop if any restore step fails. Preserve the source and diagnose the failure before trying again in a fresh project.

```sh
docker compose -p artex-restored -f compose.reporting-managed.yml exec -T database pg_restore -U reports -d reports --no-owner --no-privileges --single-transaction --exit-on-error /tmp/transition.dump
docker compose -p artex-restored -f compose.reporting-managed.yml exec -T database psql -XAt -U reports -d reports -c "SELECT (SELECT count(*) FROM assurance_accounts), (SELECT count(*) FROM assurance_engagements), (SELECT count(*) FROM assurance_events), (SELECT count(*) FROM reporting_schema), (SELECT count(*) FROM assurance_sessions)"
```

Compare the first four counts with the original. The final count must be zero. Verify workspace identity and migration checksums before admitting traffic. Securely remove the temporary dump copies from both containers once the protected backup and restore are verified.

## Verify or Roll Back

```sh
docker compose -p artex-restored -f compose.reporting-managed.yml up -d --no-build --wait
docker compose -p artex-restored -f compose.reporting-managed.yml exec -T reports /reporting -check
```

Keep general access blocked. Use the configured HTTPS origin for acceptance testing. Confirm that a previous session cannot be reused, local accounts can sign in again and roles, audit history, multilingual records and the approved export match. Restart both services and repeat the checks. Retain the recovery record and update operational commands to use the destination project before enabling writes.

If validation fails before cutover, stop the destination with `docker compose -p artex-restored -f compose.reporting-managed.yml stop`. Return to the original checkout and original settings. Start its existing containers with `docker compose -p artex-reporting-managed -f compose.reporting-managed.yml start`. Verify readiness and invalidate stale sessions before restoring access. If the new cluster has accepted writes, freeze both sides and reconcile those changes before switching back. Never discard a volume as a troubleshooting step.

See [PostgreSQL Backup and Restore](https://www.postgresql.org/docs/16/backup-dump.html), [Locale Support](https://www.postgresql.org/docs/16/locale.html) and [Automated Migration Checks](reporting-verification.md#database-upgrade-checks).
