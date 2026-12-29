# Reporting FAQ and Troubleshooting

[Choose an Installation](../reporting/README.md) · [Workspace Guide](red-team-workspaces.md) · [Verification Guide](reporting-verification.md)

## First Checks

Run these from the checkout root. Use the same Compose file and project name that started the installation. For managed mode, use `compose.reporting-managed.yml` and set `REPORTING_SECRETS_DIR` in this shell first.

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

## Identity and Database

| Symptom | Likely Cause | Recovery |
| --- | --- | --- |
| Compose requests `REPORTING_SECRETS_DIR` | Missing environment variable in the active shell | Set the absolute directory path. Verify all four files exist and the container users can read their mounted copies. |
| Reporting database unavailable | Failed initialization, mismatched password, or unexpected schema | Inspect `logs --tail 60 database`. Run `exec -T database pg_isready -U reports -d reports`. Restore the original password file or follow an approved database rotation procedure. An existing volume retains its original database credentials. |
| Reporting identity setup failed | Invalid JSON, missing credential or mismatched workspace binding | Check exact field names, lowercase GUIDs, different client and API IDs, secret path, HTTPS origin without a trailing slash and retention limits. Restore the original identity mapping for an existing volume. |
| HTTP 403 before sign-in | Host or protocol differs from the configured origin | Use the public HTTPS URL. Preserve the exact Host and overwrite X-Forwarded-Proto at the trusted proxy. Do not browse the managed API through the raw loopback address. |
| Sign-in returns to the sign-in page | Callback rejected or browser session expired | Check the exact form-post callback, secure cookies, clock, delegated scope, role assignment and authentication context. Check the identity provider’s sign-in log. Never share a token or cookie for diagnosis. |
| Reporting Access Required | The account has no eligible role | Assign exactly one appropriate workspace role. A Publisher can review reports. A Reviewer can author them. Other roles have no report-content access. |
| Records disappear after restart | Preview was used, a different project volume was mounted or retention elapsed | Check the installation mode, Compose project name, volume and last change time. Stop writes before any recovery. Never delete a volume as a troubleshooting step. |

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

Include the commit, installation mode, OS, Docker and Compose versions, affected workspace screen, approximate UTC time, HTTP status and redacted error. Reproduce with fictional records if possible. Exclude secrets, cookies, tenant details, client reports, evidence, private notes and unredacted logs. Follow the [security reporting policy](../SECURITY.md) for sensitive issues.
