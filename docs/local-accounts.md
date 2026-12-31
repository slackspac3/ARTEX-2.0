# Local Accounts

## Managed Sign-In Availability

The integrated panel resolves the client using its trusted proxy configuration. Configure `ARTEX_TRUSTED_PROXIES` only for the actual forwarding proxies. The isolated reporting fixture uses the directly connected peer. Colleagues behind the same address may share a limit.

Each process admits one verification at a time per client address. It permits an initial burst of 32, replenishing one attempt per second. After three consecutive unsuccessful verifications from that address, the delay starts at one second and doubles to a 60-second maximum. HTTP 429 includes `Retry-After`. Wait for that interval. A rejected retry does not extend the pause. A successful verification or 15 minutes of inactivity clears the failure streak. The former fixed account lock no longer applies.

Keep a second named Administrator available. Sign-in checks reserve one password-processing slot for account management. A signed-in Administrator can issue a temporary password in Manage Accounts. Resetting an account does not remove client throttling or enable a disabled account. Limits are in memory and local to one process. Shared or distributed deployments still require independent edge controls.

Browser extension capture is unavailable with managed accounts. Preserve origin and cookie protections. See the [compatibility note](reporting-faq.md#can-i-use-the-browser-extension-with-managed-accounts).

The automated [account checks](reporting-verification.md#browser-and-account-checks) cover disposable reporting accounts and the separate panel. Use an isolated restore for manual recovery rehearsals.

[Integrated Workspaces](../reporting/README.md#integrated-workspaces) · [Assurance Center](assurance-center.md) · [Fork Differences](fork-differences.md) · [Troubleshooting](reporting-faq.md)

The integrated Assurance Center stores local account records in PostgreSQL. Sign-in stays on the configured application origin. There is no company directory login, sync, tenant discovery, Microsoft token exchange, email recovery or self-service registration. The system administrator controls account provisioning and recovery. Local Preview needs no accounts and cannot save reports.

The panel account and named Assurance Center accounts have different responsibilities. Preserve the original database and [recovery material](reporting-database-migration.md) for any legacy standalone workspace. The Docker option has been withdrawn and existing users are not imported automatically.

## First Administrator

Follow these steps for a new workspace. For an existing panel account, use [Panel Password Recovery](#panel-password-recovery).

1. Confirm the configured workspace and trusted HTTPS origin with the administrator responsible for the existing integrated deployment. Follow [Manual Accounts](assurance-center.md#manual-accounts) for the workspace-specific setup verifier.
2. Store the one-time Setup Code privately. Never place the code in a URL, Git file, support request, command argument or log. The verifier is separate from the code.
3. Open the configured HTTPS origin within one hour. On Set Up Administrator, enter the Setup Code and choose a permanent password for `admin`. Confirm it and select Set Up Administrator. The code alone cannot create a session. Verify a fresh sign-in. Use at least 15 Unicode characters and at most 72 UTF-8 bytes. Control characters and all-whitespace passwords are invalid.
4. Open Manage Accounts. Create a second individually controlled Administrator for recovery, then create separate Reviewer and Publisher accounts. Confirm that both administrators can sign in independently. Do not share the initial account.
5. Empty the verifier file after successful setup. Keep the empty file available at its configured location. Restart and verify that the permanent password still works. Changing the file cannot reset an enrolled account.

There is no default password. Account creation and workspace binding are committed together. The original panel requires its own one-hour token from the private key directory. Its separate account is `ARTEX`.

### Expired or Lost Setup Code

A code expires one hour after generation. For an unclaimed workspace, restrict access until the old code expires, then have the authorized administrator replace the verifier for that same workspace using [Manual Accounts](assurance-center.md#manual-accounts). Never replace the database. For an enrolled account, use [Manage Accounts](#manage-accounts) or the recovery steps below. Replacing a setup file cannot reset an established password.

## Manage Accounts

Choose Create Account, enter a username, select one role and confirm a unique temporary password. Usernames are normalized to lowercase. They must start with a letter and contain 3 to 64 ASCII letters, digits, periods, underscores or hyphens. Use an approved separate channel to hand over the temporary password. The recipient must replace it on first sign-in.

| Action | Effect | Follow-Up |
| --- | --- | --- |
| Change Role | Replaces the single workspace role and ends existing sessions. | Have the person sign in again and verify the intended permissions. Historical authorship remains attached to the same account. |
| Reset Password | Sets a temporary credential, clears a sign-in pause and ends all sessions. | Verify the person's identity outside the application first. The user must choose a different password before receiving a session. |
| Disable Account | Stops sign-in and revokes sessions while retaining authorship. | Use this for leavers. Do not transfer the username to a different person. |
| Enable Account | Allows sign-in again. No old sessions are restored. | Reset the password separately if control of the old credential is uncertain. |
| Revoke Sessions | Ends active sessions without changing the password. | If credentials may be exposed, disable the account and arrange a password reset. |
| Change Password | Changes your own credential and signs out all your sessions. | Sign in with the new password. |

Administrators cannot disable, reassign or reset themselves through Manage Accounts. Use Change Password for your own credential. There is no destructive account deletion. A second administrator can reset a lost password. If no authorized administrator can sign in, isolate the instance and use your approved backup and recovery procedure. A changed bootstrap file is not a recovery method.

### Panel Device Sessions

[Account Security](device-sessions.md) lets a panel user end a selected sign-in or every other panel session. These actions leave managed reporting sessions in place. Use Revoke Sessions in Manage Accounts for a reporting account. If a shared browser was lost, review both sign-ins.

## Panel Password Recovery

This procedure changes only the enrolled, enabled local `ARTEX` panel account. It cannot initialise an empty database, enable a disabled account or reset named Assurance Center users. An authorised second Administrator handles those users through [Manage Accounts](#manage-accounts).

1. Verify the request and the instance. Stop all panel processes sharing that database. Confirm the database name and host independently, take a protected backup and restrict access to the recovery shell.
2. Use a trusted checkout of the same ARTEX 2.0 revision. The local helper requires Bash, a PostgreSQL client and the Go version in `go.mod` with its module dependencies. Use Python 3 to read JSON containing a connection string or escapes. Check the active database configuration before starting. Explicit connection options and `ARTEX_PG_*` variables can override the file.
3. From the repository root, start the hidden prompt. Keep the database credentials in protected configuration.

```sh
./reset-password.sh -m local
```

4. Enter the new password twice. Use at least 15 Unicode characters and no more than 72 UTF-8 bytes. All-whitespace values and control characters are rejected. Confirm the database when prompted. Cancel if it differs from the approved instance.
5. After success, restart all panel processes. Verify a fresh sign-in, check that a prior session is rejected and record the change without the password or hash. A failure requires investigation before restarting. Never restore a stale password merely to recover a session.

The helper calls the same password library as the panel. Only a salted Argon2id verifier is sent to PostgreSQL. The database role needs permission to create temporary tables and update the account, settings and sessions. Password replacement, version increment and session revocation share one transaction. If any write fails, the database rolls it back. A pre-migration database needs an existing password setting. A current database needs an enrolled user and the session table.

### Recovery on a Host Without Go

For a Linux x86-64 recovery host with Bash, GNU coreutils and a PostgreSQL client, use the `panel-recovery-linux-amd64-<attempt>` ZIP from a successful, reviewed push to this fork’s main branch. Match the deployed revision. Do not run a pull request build. Verify the original ZIP before extraction with a trusted checkout, Python 3.10 or later and the independent SHA-256 shown on the matching Actions attempt. Use the full commit ID.

```sh
python3 -B scripts/verify_ci_download.py "PATH_TO_ZIP" --revision REVIEWED_COMMIT --sha256 ZIP_DIGEST --kind panel-recovery-linux-amd64
```

Extract the verified kit into an empty private directory. Keep the manifest, metadata, both scripts and the helper together. Follow the [panel recovery precautions](#panel-password-recovery), including a verified backup and stopping panel writers. The example uses an absolute path to the existing protected database configuration. JSON with escapes or a connection string requires Python 3. Check any inherited database settings first.

```sh
sha256sum -c SHA256SUMS
chmod 700 artex-password-hash
bash ./recover-panel.sh -m local --config /absolute/path/to/config.json
```

The wrapper checks the platform and sibling files before calling the normal reset script. Cancel on any mismatch. Restart the panel after success, test the new sign-in and confirm previous sessions are invalid. This procedure applies only to an enrolled local panel account. Managed reporting accounts use Manage Accounts.

If the ZIP has expired, build a fresh kit on an approved Linux build host from a clean checkout of the same revision. Use the Go version in `go.mod` and an unused absolute output path. Transfer the kit over a trusted channel and verify the manifest independently.

```sh
bash scripts/build-recovery-kit.sh "$PWD/../panel-recovery-kit"
```

For other platforms, use an approved build system for the recovery host’s OS and architecture to build the helper from the matching revision. Verify the binary using your normal software distribution process. Place it in a protected directory outside the checkout, writable only by the trusted administrator. Here the example location is `/opt/artex/bin`.

```sh
go build -mod=readonly -o artex-password-hash ./cmd/artex-password-hash
```

On the recovery host, run the matching script with the verified absolute path. Never accept a helper supplied by an untrusted user.

```sh
ARTEX_RESET_HASHER=/opt/artex/bin/artex-password-hash ./reset-password.sh -m local
```

The old `-p` and `--new-password` arguments are disabled because command arguments can be recorded. For approved automation, a secret manager can supply one password through standard input to `./reset-password.sh -m local --password-stdin --yes`. This skips the confirmation prompt. Verify the instance separately. Do not put passwords in arguments, shell history, logs or environment variables.

Existing legacy container databases can still use the inherited recovery mode. It reads only the requested PostgreSQL values as data. Unsupported interpolation, ambiguous quoting or unreadable input can stop the operation. Check the protected configuration instead of sourcing it. This compatibility path does not restore Docker distribution.

## Roles and Data Boundaries

| Role | Reporting Permission |
| --- | --- |
| Administrator | Manages accounts. Cannot read engagement bodies, author findings or approve client reports with this role. |
| Reviewer | Authors reports and submits them for review. |
| Publisher | Reviews submissions and exports approved reports. Cannot approve a report to which the same account contributed. |
| Executive | Integrated Assurance Center summaries only. |
| Auditor | Integrated Assurance Center summary and audit access. |

Executive and Auditor are available in the integrated Assurance Center. Legacy standalone workspaces had only the first three roles. Reviewer and Publisher accounts can see all reports in their workspace, including private notes. Provide separate deployments for groups requiring separate access boundaries.

Both password changes and administrative session revocation invalidate server sessions. A request already in progress can finish, and information already displayed or downloaded cannot be withdrawn. Close sensitive tabs after signing out. Respect the sign-in delay shown for your client address. A managed session lasts at most 30 minutes.

## Password and Session Storage

Panel password reset and [Panel Key Rotation](OPS.md#panel-key-rotation) are separate procedures. Verify schema compatibility before key rotation. Check reporting sessions independently. Review the [managed panel gate](authorization-audit-review.md) for the Request ID, response status and separately confirmed database transactions. Administrators and Auditors can review these in Audit History.

New local account passwords use Argon2id version 19 with 64 MiB of memory, three passes, one lane, a fresh random 16-byte salt and a 32-byte verifier. Password changes replace the salt and verifier. The original panel upgrades existing bcrypt records on successful sign-in. Users who cannot sign in retain their old verifier until a successful password change or reset. Protect database backups as credential material. Database service credentials are separate deployment secrets and must remain outside the checkout. The service stores the digest of a random session token. The reporting cookie is Secure, HttpOnly and restricted to the same site. Use a dedicated HTTPS origin with a trusted proxy and do not log request bodies or cookies. The local login does not add a second factor. Review deployment controls before using customer records. See the [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) for background.

## Existing Directory-Bound Installations

Keep the old database offline if it is retained only for records. When preserving an existing workspace is necessary, the supplied database-owner transition is optional, explicit and irreversible on the selected copy. It never imports identities or contacts a directory.

1. Stop writes, take a verified backup without active sessions, and record the old release and workspace name. Obtain the data owner's approval. Restore into an isolated copy with its own volume, network and credentials. Do not run the transition on the original database.
2. Review `reporting/transition-to-local.sql` with the database owner. It expects the existing workspace and the original assurance and engagement tables. Verify the approval migration separately when upgrading. It rejects a wrong name or a local binding. It clears assurance sessions and reopens pending reviews for fresh authorship. Approved reports and historical actor references remain. No old identity is automatically linked to a new login.
3. With the application stopped, use the approved PostgreSQL client connection for the restored copy. The example assumes a preconfigured local PostgreSQL service definition called `review-copy`. Replace `harbor` with the exact existing workspace slug. Run from the checkout root.

```sh
psql "service=review-copy" -v expected_workspace=harbor -f reporting/transition-to-local.sql
```

4. Start only the new version against the copy. Use the same workspace slug, new account configuration, and a newly generated setup verifier. The service adds the local account table and provisions the first administrator. Follow the first sign-in steps above.
5. Recreate named accounts manually. Review previously submitted work with the original contributors before resubmission. Historical actor references are preserved but the service cannot determine that a newly created login belongs to an earlier contributor. Enforce reviewer independence manually for historical work. Verify audit records, record counts, permissions, retention and report outputs before cutover.
6. Keep the original backup untouched. For rollback, stop the new instance, reconcile any subsequent writes with the records owner and restore the original release and backup in the approved environment. An older binary cannot read the new local binding.

## Release Check

Confirm that sign-in has no directory redirect, a Reviewer cannot open Manage Accounts, and an Administrator cannot download an engagement. Verify that disabling an account invalidates its existing session on the next protected request, and that changing roles does not erase previous authorship. Repeat after upgrades. See the [verification guide](reporting-verification.md).
