# Legacy Reporting Database Recovery

Use this guide to protect records from an existing standalone reporting workspace after withdrawal of the Docker option. No automatic migration into integrated reporting is available. Do not point the panel at a standalone volume or attach a production volume to a test fixture. Local Preview held edits only in its browser tab.

## Prepare the Change

1. Identify the data owner and arrange a maintenance window. Record the original software revision, image IDs, database major version, project and volume names, schema history, workspace binding and origin. Keep configuration and secret references in protected storage.
2. Preserve the existing volume and software. A checkout change does not update or move existing data. Confirm adequate space for an additional isolated copy. Check custom roles, grants, extensions, collations and locale-sensitive indexes with the database administrator.
3. Record counts of accounts, engagement records, retained approvals where present, audit events and migrations. Compare the approval digest and public report on the isolated restore. The fourth reporting migration, `engagement_approvals.sql`, preserves current legacy approvals on access. Historical text already overwritten cannot be restored from current rows. Retain a securely stored approved sample for comparison. Keep any [account transition](local-accounts.md#existing-directory-bound-installations) separate from recovery.
4. Rehearse the recovery before the change. Confirm who can authorize a cutover or rollback and how to prevent conflicting writes.

## Take the Final Backup

Block inbound requests and pause writers. Have the database administrator make a logical PostgreSQL backup without active session data. Preserve the original configuration and protected recovery files separately. Record the backup time, source revision and SHA-256 digest. Store the dump in access-controlled encrypted storage outside the repository.

Verify the copied dump against the recorded digest. A checksum confirms the bytes survived copying. A successful isolated restore is also required. Stop if the source, revision, digest or ownership is unclear. Keep credentials, dumps, client data and audit records out of support requests.

## Restore to a Fresh Project

Use a separate empty database in an isolated recovery environment with its own storage and credentials. Restore only a trusted backup from the intended workspace. Preserve the original database, migration history and workspace identity. Do not alter existing ownership, delete tables, edit migration checksums or create a missing marker to force startup.

Older Debian and Alpine images use different account IDs and locale implementations. The error `Existing database needs a logical restore` protects an older cluster from reuse. Have the database administrator rebuild indexes as part of logical recovery, then verify sorting, uniqueness, extensions and privileges. If restore fails, preserve the error and diagnose it before retrying on a fresh copy.

## Verify or Roll Back

- Compare the four recorded counts, workspace binding and migration checksums. Verify that the restored session table is empty and old sessions cannot be reused.
- With general access still blocked, verify sign-in, role restrictions, historical authorship, audit records and the approved export. Check multilingual records and repeat after restart.
- Record who accepted the comparison and where recovery evidence is stored. Retain the original backup under the applicable retention policy.
- If validation fails, keep the destination isolated. Restore the last accepted configuration and verified data using the retained recovery procedure. Reconcile any later writes with the records owner before restoring access. Never discard a volume to diagnose a failed recovery.

See [PostgreSQL Backup and Restore](https://www.postgresql.org/docs/16/backup-dump.html), [Locale Support](https://www.postgresql.org/docs/16/locale.html) and [Automated Migration Checks](reporting-verification.md#database-upgrade-checks).
