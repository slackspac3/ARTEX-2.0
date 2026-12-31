# Panel Device Sessions

Use Account Security to end one sign-in on a lost device or to sign out every other panel session. Each sign-in creates a separate session. A single browser or phone can have several. The panel and [Assurance Center accounts](local-accounts.md) have separate sign-ins.

## Review Active Sessions

1. Open the profile menu and choose Account Security. Confirm the account, connection and timestamp under This Session. Use a trusted HTTPS connection before entering a password.
2. Review Other Sessions. Compare the browser, Signed In and Last Seen values. Browser names are self-reported. Background requests can update activity. Times use your browser’s time zone.
3. Use Next Page or Previous Page to review up to 19 other sessions per page. This Session stays at the top. A stable order keeps activity updates from moving entries between pages. Use Refresh to start a new review after another sign-in or sign-out.

The panel shows browser families only. It omits addresses, raw user agents, session IDs, password verifiers and tokens. Older sign-ins without a session record cannot manage sessions. Sign in again if prompted.

## End a Session

- Select Sign Out Session beside the entry, review its sign-in time, enter your current panel password and confirm. Only that entry ends. Your current session and every other entry remain active.
- Select Sign Out Other Sessions to end every other active session for this account, including sessions on other pages. Confirm with your current password.
- To end your current session, use the profile menu’s sign-out action.

Refresh the list after a timeout. An entry may have expired or ended elsewhere. If you cannot identify a session reliably, investigate first. A sign-out does not change your password. For suspected password exposure, follow the [administrator guidance](../SECURITY.md#panel-administrator-password).

## Access and Audit

The server checks account ownership and activity again when reading each page. A revocation verifies the password, locks the account and checks the caller’s session again before updating. An inactive, foreign, missing or current session cannot be selected for single-session revocation. The password-change attempt limit applies. Audit entries record the action, outcome, internal user number and count without the target reference or password.

The serving process clears cached session grants after a successful update. Other processes may use a cached decision for up to two seconds. Requests already in progress can finish. A later sign-in creates a new session.

## Panel API Compatibility

This adapts [ARTEX #2653](https://github.com/BaaRai/ARTEX/pull/2653) to the fork’s existing panel session API and confirmation policy. All responses use `Cache-Control: no-store`.

| Request | Contract |
| --- | --- |
| `GET /api/me/sessions` | Retains `username`, `https`, `observed_at`, `total` and `sessions`. Each row adds an opaque `ref`. The first entry is the caller. `total` counts active sessions across all pages, including the caller. |
| `GET /api/me/sessions?after=…` | Use the last response’s nonempty `next` value. An empty `next` marks the end. The current session repeats at the top. The other entries follow the cursor. |
| `POST /api/me/sessions/revoke` | The JSON body requires `ref` and `password`. A successful response has `revoked` equal to one. An empty reference never means all sessions. |
| `POST /api/me/sessions/revoke-others` | The existing JSON body requires `password`. A successful response includes the number revoked. |

References cannot authenticate a user. Never pass a password in the URL. Treat references and cursors as private. A malformed cursor or reference returns 400. Sign in again after a 401. A 403 can mean password confirmation failed or the session is too old. A 404 for a selected entry discloses no details about other accounts. For 429, wait for the interval in `Retry-After`. For 503, confirm database availability and refresh before retrying.
