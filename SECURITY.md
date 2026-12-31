# ARTEX 2.0 Security Policy

Review [Approval History](docs/red-team-workspaces.md#review-an-approved-version) and [Outstanding Verification](docs/upstream-maintenance.md#outstanding-verification). Account aliases and shared administrator evidence support independent review. A published snapshot does not establish the identities of the people who used those accounts.

Review [Panel Device Sessions](docs/device-sessions.md) for an individual sign-out and [Model Timings](docs/model-telemetry.md) for workspace boundaries. Exclude session references, prompts, private URLs, response bodies and raw headers from public reports.

[Package Maintenance](docs/package-maintenance.md) covers patch review, image verification, backups and rollback. The dependency gate covers three PostgreSQL builds. The integrated application image, deployed systems and other OS packages require separate review. Do not send private audit output to public issue trackers.

## Release Evidence

Check the [Release Readiness Dashboard](docs/testing-coverage.md) and [verify the evidence downloads](docs/testing-coverage.md#verify-the-downloads) for your revision. The dependency audit fails on critical and high findings. [Dependency Remediation and Audit Scope](docs/dependency-remediation.md) explains the remaining risks. The [integration test environments](testing/release/integrations/README.md) require dedicated non-production credentials. Keep sensitive findings, customer identifiers and secrets out of public issues and job logs.


## Engagement Report Data

Report suspected access across workspaces, contributor self-approval, stale releases or private fields in an export using the private process below. Use a fictional reproduction. Do not attach client evidence, tokens, secret files, database dumps or confidential reports. Review the [client output boundary](docs/red-team-workspaces.md#6-client-report) and [integrated access controls](reporting/README.md#integrated-workspaces).

Use [named local accounts](docs/local-accounts.md) for managed reporting. Keep bootstrap and recovery material outside the checkout. Protect the host secret directory and database backups. After suspected compromise, have another Administrator disable the affected account, confirm session termination and follow the incident procedure. Preserve audit references and remove sensitive data from any reproduction.

In the [version 2 editor](docs/assessment-review.md), new records start as internal. Include in Client Report makes a record eligible for export after approval. Other fields, including service names, OT confirmation references and retest decisions, can appear in the report without that checkbox. Use approved aliases throughout. The original report format includes every event. Upgrading an editable draft resets all event selections.

[English](SECURITY.md) · [Deutsch](SECURITY.de.md) · [日本語](SECURITY.ja.md) · [Русский](SECURITY.ru.md) · [简体中文](SECURITY.zh-CN.md)

## Panel Administrator Password

Use [Panel Password Recovery](docs/local-accounts.md#panel-password-recovery) for an enrolled account. The recovery helper rejects command-line password input and uses the shared Argon2id policy. Report any cross-company data, unexpected credential transfer or untrusted signed evidence through the private reporting process. Keep all credentials and original customer records out of tickets.

On this fork, the original panel’s fixed administrator account is `ARTEX`. Use the one-time Setup Token at `/setup` over loopback or trusted HTTPS. Set a unique password in a password manager. Keep the token, password, recovery files and password verifiers out of support requests. Managed reporting has [separate local accounts](docs/local-accounts.md). Never reuse a panel password for reporting.

New panel passwords require at least 15 Unicode characters and at most 72 UTF-8 bytes. Control characters and all-whitespace passwords are invalid. The server stores a salted Argon2id verifier. An existing bcrypt credential can still sign in and is upgraded after successful authentication. Rehashing alone cannot strengthen an old password. Replace weak or reused passwords with Change Password.

## Report a Fork Issue

For an issue in [slackspac3/ARTEX-2.0](https://github.com/slackspac3/ARTEX-2.0), check the fork's [Security tab](https://github.com/slackspac3/ARTEX-2.0/security). Use private vulnerability reporting if available. Otherwise confirm a private channel with the fork maintainer before sending details. Never put vulnerability details in a public issue, discussion or CI log. The upstream project's reporting channel is for upstream issues.

## Supported Versions

Identify the exact fork commit, platform and affected component. The fork's main branch is a development branch. Upstream release and support statements apply to the original ARTEX project. Older reporting images are retired. Keep existing configuration, backups and data protected.

## Reporting a Vulnerability

Include the expected behavior, observed impact, minimal fictional reproduction and any proposed mitigation. Identify the CLI or Docker path, operating system and affected revision. Remove credentials, traffic, customer data and identifying details from all evidence. If a credential was shared, follow your incident process and rotate it. Review the [privacy checks](INSTALL.md#privacy-checks) before sharing diagnostics.

## Scope and Authorized Testing

ARTEX 2.0 is an offensive-security tool. Test only against:
- Your own ARTEX 2.0 deployment in a lab or local environment;
- Systems you own;
- Targets explicitly authorized in writing (bug bounty, pentest contract, etc.).

Testing, scanning, or exploiting third-party systems without explicit authorization is strictly prohibited. Reports that violate this principle may be closed without action.

## Trusted Inputs and Scope Enforcement

ARTEX 2.0 trusts the scanner output file (`output.json`) that `ingest_bbot` reads. The `scope_distance` field carried on scope-relevant events is the scanner's own verdict and is ingested as-is: an event the scanner marks in scope (per its own `-s`/`--no-scope` configuration) is treated as in scope without being re-checked against ARTEX 2.0's rule set.

The enforced trust boundary for asset insertion is `insert_assets`, which runs every candidate through `EvaluateAssetGate`: block rules always apply, and a task allow-list is enforced when one is configured. A rejected candidate is returned as an `insertion forbidden` error for that asset and is never inserted, so it cannot reach task execution. `in_scope_not_asset` in the `ingest_bbot` result is a different count: in-scope events that are not asset types (findings and the like).

Accepted gap: when a task has no allow-list, there is no allow rule to apply (block rules still run), and any host carried on an in-scope event that is not blocked enters the graph as an asset. Operators who rely on the scanner's scope rules alone should configure an allow-list per task, or review `output.json` before feeding it to ARTEX 2.0. Cross-checking ingested events against ARTEX 2.0's own rule set would change what existing scanner configurations mean for those operators, so it is treated as a deliberate design question (see #317), not an accepted vulnerability.

## Outbound Model Listing (`POST /api/llm/models`)

`POST /api/llm/models` fetches model lists from the provider endpoint and optional HTTP proxy supplied in the request. By default, ARTEX 2.0 allows only `http` and `https` URLs whose hosts resolve exclusively to public IP addresses (blocking loopback, RFC1918 private networks, IPv6 unique-local `fc00::/7`, link-local/cloud metadata such as `169.254.169.254`, unspecified, and multicast addresses, carrier-grade NAT `100.64.0.0/10`, the benchmarking range `198.18.0.0/15`, `192.0.0.0/24` and the reserved block `240.0.0.0/4`; a NAT64 `64:ff9b::/96` or 6to4 `2002::/16` address is judged by the IPv4 address it embeds), and enforces the same checks on redirects and at dial time. A non-200 answer from the endpoint is reported by its status only; its body is not returned. The built-in local Ollama default (`http://127.0.0.1:11434/v1`) is permitted only when the request leaves `base_url` empty for the `ollama` provider.

Operators running self-hosted LLM gateways or Ollama on a LAN or Docker bridge can allow specific endpoints with `ARTEX_LLM_PRIVATE_ENDPOINTS`, a comma-separated list of exact `host:port` entries (for example, `127.0.0.1:11434,host.docker.internal:11434,192.168.1.10:11434`). A URL whose `host:port` matches an entry may resolve to a loopback or private address, or to an address in `100.64.0.0/10` or `198.18.0.0/15` (an overlay network, a fake-IP resolver), while scheme restrictions, link-local/cloud-metadata blocks, the other reserved ranges above, and redirect validation still apply; everything else stays refused. Leaving `ARTEX_LLM_PRIVATE_ENDPOINTS` unset or empty keeps the strict public-only policy. `0.0.0.0/8` is otherwise refused too, but a listed endpoint may resolve to the one address `0.250.250.254` in it, which OrbStack gives `host.docker.internal`.

## Agent Process Isolation

### Management-network destinations

Task egress in `ARTEX_SANDBOX=required` refuses `100.64.0.0/10` and
`fd7a:115c:a1e0::/48`, including IPv4-mapped and standard NAT64/6to4 forms.
Even an exact task CIDR or `0.0.0.0/0` / `::/0` cannot open these ranges.
This applies to the worker proxy and panel tools using `sandbox.EgressPolicy`;
it does not add network containment to sandbox-off execution or to an external
browser/MCP service. Keep those services behind their own network policy.

Notification HTTP/SMTP and the Telegram chat bridge refuse the same ranges
at connection time. For a self-hosted integration, set
`ARTEX_NOTIFY_PRIVATE_ENDPOINTS` to comma-separated exact `host:port` entries,
for example `relay.example:443,[fd7a:115c:a1e0::42]:8443`. Restart the panel with
the updated environment after adding or removing entries. With Compose,
recreate the panel container: `docker compose restart` retains its old environment.
Exception hostnames must be ASCII (use Punycode for internationalized domains)
and are case-insensitive; a trailing dot must match because it changes DNS
search behavior. Ports are required, including default ports.
IPv6 literals may include an interface zone, for example
`[fd7a:115c:a1e0::42%eth0]:443` (use literal `%`, not URL-encoded `%25`).
The zone is case-sensitive and must match exactly; a zoned entry does not
grant access to the zone-free address or another interface.
Invalid entries grant nothing. This setting only opens the management ranges,
not loopback/link-local/metadata destinations. `ARTEX_NOTIFY_ALLOW_LOCAL` does
not open management ranges. DNS resolution to the configured resolver and
dashboard links included in messages continue to work.

LLM integrations retain their separate `ARTEX_LLM_PRIVATE_ENDPOINTS` policy.
Neither service allowlist grants task tools access. Previously scoped
management-network targets will be refused after the upgrade is applied.

For an upgrade, stop affected task execution and terminate its old worker and
proxy containers/Pods, confirming they have terminated; preserve workspace
volumes. Upgrade every panel replica, the runner, proxy images and Kubernetes
chart together, confirming that no old panel process remains.
A runner restart alone is insufficient: Kubernetes can adopt live proxies
with their previous image and environment, and Docker recovery cleanup can fail.
Before resuming affected task commands, recreate and verify their sandboxes:
the proxy must use the updated image and `ARTEX_NEVER_CIDRS` must contain the
management ranges and embedded forms listed above. On Kubernetes, also verify
the per-task NetworkPolicy excludes those ranges; Helm admission checks object
writes and does not update existing Pods. Readiness alone does not verify these
denials: test them against controlled fixtures. Also verify a panel tool refuses
a controlled management destination even when task scope includes it, and
verify panel notification refusal without a matching endpoint exception.
Keep tasks stopped if replacement or verification fails.

CGNAT is shared with other networks; these ranges do not identify every tailnet
route. Subnet routers can expose other prefixes. Custom protected CIDRs and
task-specific exceptions are outside this initial policy; unrelated RFC1918
scope and notification behavior are unchanged.

### Executor isolation

The server runs as root, but the processes an agent starts (Bash, the interactive shell, custom tools and stdio MCP servers) run as the unprivileged uid and gid set by `-exec-uid` and `-exec-gid` (default 10001). Only the run directories and their own home (`<data>/exec-home`) are writable by them. No agent working directory is an ancestor of another: the main agent and the planner work in `tasks/<id>/main`, a worker in `tasks/<id>/i<N>`, a chat in `sessions/<id>`. Their parents (`tasks/`, `sessions/` and `tasks/<id>`) are root:root 0755, so the executor cannot create, rename or remove an entry there, and only the leaves are shared with the executor group (setgid, 0775); with the drop active the server creates each level without following a symlink. With `ARTEX_SANDBOX=required`, `tasks/<id>` is also the `/workspace` of the task's containers, which run as the executor uid: when an agent of the task starts, the server makes it root with the executor group, 3775 (setgid and sticky), so a container can add entries there and cannot rename or remove a run directory. `artex-runner` still gives the directory to that uid when it starts a container, and until the next agent of the task starts, its processes can rename the run directories too. Entries that a task already had directly under `tasks/<id>/` before this layout (uploads, files the main agent wrote there) are not moved and are shared with the executor group again, at start-up and on archive restore, so for tasks in progress too, while `tasks/<id>` itself stays root:root 0755: the main agent's new run directory `main/` is empty on its first turn, and the earlier artifacts stay under `tasks/<id>/` and are reached through Bash only. `keys/` (`jwt.key`, `secret.key`), the config file and the MITM CA key are root-only, and the server's environment block no longer carries `ARTEX_PG_DSN`, `ARTEX_SECRET_KEY`, the LLM API keys or the LLM proxy and base URLs (Linux). The agent's file tools (Read, Write, Edit, MultiEdit, LS, Glob, Grep) run inside the server but reach only the run's working directory, for a worker also the `shared` directory of its task, and for Read, LS and Grep alone the spill directory of the run's own task or chat session (see below): paths are opened through `os.Root`, so absolute paths elsewhere, `..` and symlinks leading out are refused, and a working directory reached through any symlink is refused. The executor cannot replace a run directory or one of its parents, so the race that remains is the swap between an `EvalSymlinks` check and the open of a file inside a run directory, which the executor can do only inside a leaf (every executor process has the same identity, so this is any leaf, never a leaf itself or its parents). `ingest_bbot` reads its file through the same confinement. Custom-tool scripts are protected only when the executor privilege drop is active: they are then written to `<data>/exec-scripts`, a root-owned directory the executor can read and cannot change; with the drop disabled they still go to `.tools/` under the run directory. Command-output spills (the full output of a tool call over the size cap, written by Norma inside the server) follow the same rule: with the drop active they go to a root-owned directory per task or chat session outside the run directory, `<data>/spill/tasks/<id>` or `<data>/spill/sessions/<id>` (root with the executor group, 0750, below root:root 0755 parents), which is deleted and archived with the task, or deleted with the conversation. The executor cannot create, rename or remove an entry there. Norma writes a spill file 0600 and the server makes it root with the executor group, 0640, when the tool call returns: the agent reads it with Read, LS or Grep, by its absolute path, or with Bash where its shell sees the data directory. The file tools take the task or session from the run, not from the path, so the spill of another task or session is refused, and Write, Edit, MultiEdit and Glob are refused there. All agents of a task share its spill directory. With the drop disabled spills still go to `cmd-output/` under the run directory. Residual, not closed here: the other root reads and writes by path remain open, and a symlink the executor places can redirect them, so root may read or write outside the workspace. They are `ingest_scan_output` (a root read by path), chat uploads under the `tasks/<id>/main/uploads/` or `sessions/<id>/uploads/` directories, task archive packaging (`lstat` then open by path), and the background-task output that Norma writes inside the server under `os.TempDir()/norma` (`<tmp>/norma/<session>/tasks/`), a path ARTEX 2.0 does not choose: with the drop active the server creates that directory root:root 0755 at start-up, before any agent process runs, and refuses to start when it is a symlink or not a directory, or when a pre-existing `<tmp>/norma` is one the executor can write (this can refuse a start that worked before; the operator remedy is to remove that directory or set `TMPDIR` to a directory the executor cannot write; ARTEX 2.0 never modifies or deletes the directory), but a directory already there under another owner is used as found, with a warning in the log. `TMPDIR` must be a root-controlled path: the start-up check follows `TMPDIR` and inspects `<tmp>/norma` and its immediate parent only, so a symlink or an ancestor below a directory the executor can write is not detected, and POSIX ACLs are not inspected. The `ask_operator` image staging is narrower than those. It creates `tasks/<id>/uploads` with `Mkdir` and checks it with `Lstat` (a symlink or anything that is not a directory is refused), gives the copy a random name `ask-operator-<unixnano>-<8 hex>.<ext>` created with `O_EXCL` and mode 0640, so it never overwrites a file, and opens the source only when the `Lstat` of the path and the `Stat` of the opened file agree (`os.SameFile`). What remains there: a directory component inside the run directory can be swapped for a symlink between the check and the open, so root can still read a file outside the run directory and stage a copy of it; an `uploads/` directory that existed before start-up or an archive restore is shared with the executor group and stays group-writable, so a staged copy can be replaced after it is written and the operator may see another image; with `fs.protected_hardlinks=0` a hard link to a file the executor cannot read is copied; and a FIFO swapped in after the `Lstat` blocks the call. The Docker image has no setuid programs and `docker-compose.yml` sets `no-new-privileges`. These are a containment layer, not a sandbox: an executor can still read world-readable files under the data directory, reach the loopback API and the database if the network allows it, and use any credential it was given through the platform. Persistence tools (custom tools, MCP servers, skills) need operator approval by default.

### Built-in destructive-command rules

The seeded `[built-in]` destructive-command intercept rules (covering `rm -rf`, critical system paths, `find -delete`, `shutil.rmtree`, disk wipes, SQL drops, and destructive HTTP requests) are a defense-in-depth tripwire against common and accidental destructive command spellings, not an exhaustive syscall-level security boundary. A command running in an unrestricted interpreter or through arbitrary scripting can perform equivalent filesystem or state changes without matching every pattern. Operators who rely on hard filesystem and process containment must run with `ARTEX_SANDBOX=required` (isolated per-task worker container with read-only root filesystem and writable `/workspace` only). Landlock enforcement is configured separately on `artex-runner` via `ARTEX_LANDLOCK`: its default `enforce` mode degrades to running unconfined with a warning when a worker cannot enforce Landlock, so operators who require fail-closed Landlock confinement must additionally set `ARTEX_LANDLOCK=required` on the runner and verify worker kernel/runtime Landlock support.

## What to Expect

This is an open-source project maintained on a best-effort basis. We aim to acknowledge a report within about a week and keep you updated, but we cannot guarantee specific response or fix timeframes.

## If a Report Is Accepted

- We will open a private **GitHub Security Advisory** for coordination.
- We will identify the release containing the fix when it is published.
- We may request a **CVE** if the vulnerability qualifies.
- We will credit you or your organization in the advisory if you wish.
- Default disclosure timing: **90 days** after a fix is available, or earlier by mutual agreement. If the vulnerability is being exploited in the wild, we may disclose earlier.

## If a Report Is Declined

We will explain the reason, for example:
- It is not a security vulnerability but intended behavior.
- It is outside ARTEX 2.0’s scope (e.g., an issue in an LLM provider, PostgreSQL, Docker, or a browser).
- There is insufficient information to reproduce it.
- The report only states that “the tool can be misused” without identifying a specific technical flaw in ARTEX 2.0.

Where appropriate, we may convert the report into a public hardening issue or feature request.

## Out of Scope

The following are generally **not** considered ARTEX 2.0 security vulnerabilities:
- Attacks or scans against systems you do not own or are not authorized to test.
- Self-XSS, spam, or brute-force without real impact.
- Large-scale DoS/DDoS or resource-exhaustion attacks.
- Social engineering targeting maintainers or users.
- Issues that exist only in third-party dependencies and do not affect ARTEX 2.0.
- Reports that “ARTEX can be used to attack systems” when the user has valid authorization — this is the nature of a penetration-testing tool, not a vulnerability.
- Missing headers or hardening configuration without a concrete security impact.

## Safe Harbor

We welcome ethical security research. If you follow this policy and test only within authorized scope, we will not pursue legal action against you for good-faith research. This does not exempt you from applicable laws in your jurisdiction.

## Disclosure Policy

- Do not publicly disclose vulnerability details before a fix is available or before the coordinated disclosure period ends.
- Do not publish a public PoC without maintainer consent.
- If you do not receive a response within a reasonable time, please ping the contact channel above before disclosing.

Thank you for helping make ARTEX 2.0 safer.

## Key Rotation and Fail-Closed Startup

- **Fail-closed startup**: ARTEX 2.0 tightens the key directory to `0700` on startup
  (counteracting host bind mounts that mask the image's `0700`), verifies in
  `IsolationSelfTest` that `keys/`, `jwt.key`, `secret.key`, and `config.json`
  are unreadable by the executor UID, and refuses to start if isolation checks
  fail unless `ARTEX_ALLOW_UNISOLATED=1` is explicitly set.

### Panel Key Rotation

Check compatibility first with `scripts/rotate-secrets.sh --check`. This step does not rotate keys. Database commit and file replacement are separate operations. Preserve recovery material until the administrator verifies both. Follow [Panel Key Rotation](docs/OPS.md#panel-key-rotation) for the correct tool, database and recovery procedure. Sign-in for managed reporting remains independent.

### Governance and Evidence

Keep service-limited approvals separate from host permissions. Hold ambiguous historical exclusions and retain the original policy. Correlate the Request ID with the HTTP result and separate confirmation. Report discrepancies privately with the revision and redacted evidence. Never post account cookies, private rule values or live request logs.

[AI Governance](docs/ai-governance.md) returns aggregate operational data. Check preservation holds independently. Keep key files, private logs and original traffic out of public issues. A request receipt alone is insufficient to establish a completed action. See [Authorisation and Audit Review](docs/authorization-audit-review.md).
