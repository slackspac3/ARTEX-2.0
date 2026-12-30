# Local Accounts

The automated [account checks](reporting-verification.md#browser-and-account-checks) cover disposable reporting accounts and the separate panel. Use an isolated restore for manual recovery rehearsals.

[Reporting Installation](../reporting/README.md) · [Assurance Center](assurance-center.md) · [Fork Differences](fork-differences.md) · [Troubleshooting](reporting-faq.md)

Managed reporting in ARTEX 2.0 uses its own PostgreSQL accounts. Sign-in stays on your reporting origin. There is no company directory login, sync, tenant discovery, Microsoft token exchange, email recovery or self-service registration. The system administrator controls account provisioning and recovery. Local Preview needs no accounts and cannot save reports.

The [account checks](reporting-verification.md#browser-and-account-checks) use separate disposable databases for the panel and managed reporting. A passing panel sign-in does not verify your reporting origin. Test both recovery paths if you operate both services.

## First Administrator

1. Follow [Managed Docker](../reporting/README.md#managed-docker) to prepare the database credentials, HTTPS origin and account settings. Choose an empty, dedicated reporting database and a private directory outside the repository. For the integrated application, see [Manual Accounts](assurance-center.md#manual-accounts).
2. [Generate the setup code](../reporting/README.md#4-start-and-verify) for that workspace in a private terminal. The setup command creates a 256-bit random code. Only its salt, Argon2id verifier, workspace, format version and expiry go into `bootstrap_verifier`. Never place the code in a URL, Git file, support request, command argument or log.
3. Start the service and open the configured HTTPS origin within one hour. On Set Up Administrator, enter the Setup Code and choose a permanent password for `admin`. Confirm it and choose Set Up Administrator. The code alone cannot create a session. Verify a fresh sign-in. Use at least 15 Unicode characters and at most 72 UTF-8 bytes. Control characters and all-whitespace passwords are invalid.
4. Open Manage Accounts. Create a second individually controlled Administrator for recovery, then create separate Reviewer and Publisher accounts. Confirm that both administrators can sign in independently. Do not share the initial account.
5. Empty the verifier file after successful setup. Leave the empty file mounted for Compose. Restart and verify that the permanent password still works. Changing the file cannot reset an enrolled account.

There is no default password. Account creation and workspace binding are committed together. The original panel requires its own one-hour token from the private key directory. Its separate account is `ARTEX`.

### Expired or Lost Setup Code

A code expires one hour after generation. If a code is lost before enrollment, keep the service offline until it expires. With the application stopped and the workspace still unclaimed, move the old verifier out of the mount path, generate a fresh file for the same workspace, and recreate the reporting container using the same database volume. Never replace the database. If setup has already succeeded, use [Manage Accounts](#manage-accounts) or the recovery steps below. The installer cannot overwrite an active user’s password.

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

## Roles and Data Boundaries

| Role | Reporting Permission |
| --- | --- |
| Administrator | Manages accounts. Cannot read engagement bodies, author findings or approve client reports with this role. |
| Reviewer | Authors reports and submits them for review. |
| Publisher | Reviews submissions and exports approved reports. Cannot approve a report to which the same account contributed. |
| Executive | Integrated Assurance Center summaries only. |
| Auditor | Integrated Assurance Center summary and audit access. |

Standalone managed Docker offers the first three roles. Executive and Auditor are for integrated installations. Reviewer and Publisher accounts can see all reports in their workspace, including private notes. Provide separate deployments for groups requiring separate access boundaries.

Both password changes and administrative session revocation invalidate server sessions. A request already in progress can finish, and information already displayed or downloaded cannot be withdrawn. Close sensitive tabs after signing out. Five failed password checks pause sign-in for 15 minutes. A managed session lasts at most 30 minutes.

## Password and Session Storage

New local account passwords use Argon2id version 19 with 64 MiB of memory, three passes, one lane, a fresh random 16-byte salt and a 32-byte verifier. Password changes replace the salt and verifier. The original panel upgrades existing bcrypt records on successful sign-in. Users who cannot sign in retain their old verifier until a successful password change or reset. Protect database backups as credential material. Database service credentials are separate deployment secrets and must remain outside the checkout. The service stores the digest of a random session token. The reporting cookie is Secure, HttpOnly and restricted to the same site. Use a dedicated HTTPS origin with a trusted proxy and do not log request bodies or cookies. The local login does not add a second factor. Review deployment controls before using customer records. See the [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) for background.

## Existing Directory-Bound Installations

A new local workspace is the simplest starting point. Keep the old database offline if it is retained only for records. When preserving an existing workspace is necessary, the supplied database-owner transition is optional, explicit and irreversible on the selected copy. It never imports identities or contacts a directory.

1. Stop writes, take a verified backup without active sessions, and record the old release and workspace name. Obtain the data owner's approval. Restore into an isolated copy with its own volume, network and credentials. Do not run the transition on the original database.
2. Review `reporting/transition-to-local.sql` with the database owner. It expects the existing workspace and both reporting migrations. It rejects a wrong name or a local binding. It clears assurance sessions and reopens pending reviews for fresh authorship. Approved reports and historical actor references remain. No old identity is automatically linked to a new login.
3. With the application stopped, use the approved PostgreSQL client connection for the restored copy. The example assumes a preconfigured local PostgreSQL service definition called `review-copy`. Replace `harbor` with the exact existing workspace slug. Run from the checkout root.

```sh
psql "service=review-copy" -v expected_workspace=harbor -f reporting/transition-to-local.sql
```

4. Start only the new version against the copy. Use the same workspace slug, new account configuration, and a newly generated setup verifier. The service adds the local account table and provisions the first administrator. Follow the first sign-in steps above.
5. Recreate named accounts manually. Review previously submitted work with the original contributors before resubmission. Historical actor references are preserved but the service cannot determine that a newly created login belongs to an earlier contributor. Enforce reviewer independence manually for historical work. Verify audit records, record counts, permissions, retention and report outputs before cutover.
6. Keep the original backup untouched. For rollback, stop the new instance, reconcile any subsequent writes with the records owner and restore the original release and backup in the approved environment. An older binary cannot read the new local binding.

## Release Check

Confirm that sign-in has no directory redirect, a Reviewer cannot open Manage Accounts, and an Administrator cannot download an engagement. Verify that disabling an account invalidates its existing session on the next protected request, and that changing roles does not erase previous authorship. Repeat after upgrades. See the [verification guide](reporting-verification.md).
