# ARTEX 2.0 Operations

## Process Health and Readiness

Use GET `/api/health` without an Authorization header for process liveness. The minimal response remains healthy during a database outage. Use GET `/api/ready` for readiness. On HTTP 503 keep the instance out of service, check storage and workspace binding, then verify recovery before routing traffic. Do not clear credentials or restart a healthy process to work around a database failure.

Check [Managed Sign-In Availability](local-accounts.md#managed-sign-in-availability) when verifying proxy identity and shared addresses. Test failover and probes on an isolated copy before a production rollout.

[artex-install-status-begin]: #

Reporting remains in Assurance Center. CI provides test results, a dependency audit and a Linux x86-64 panel recovery kit. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

Before sharing a build, check [local access and build exclusions](../INSTALL.md#privacy-checks) and [verify each download](testing-coverage.md#verify-the-downloads). Record the commit and run attempt. Review [Outstanding Verification](../INSTALL.md#outstanding-verification) before making a deployment decision.

Record reporting health, database health and full application acceptance separately. Review [Installation Scope](../INSTALL.md#installation-scope) before recording deployment status.

[Package Maintenance](package-maintenance.md) covers patch review, database verification, backups and rollback. Keep the [Release Readiness Dashboard](testing-coverage.md#find-a-report) and dependency audit with the change record. [Verify the ZIPs](testing-coverage.md#verify-the-downloads), compare each commit and originating attempt and record acceptance of any remaining risks. A green run still requires assessment of advisory findings and manual checks.

Before deployment, match the [verification run](reporting-verification.md#automated-checks) to the exact source revision. Document separate acceptance for the [conditions outside CI](reporting-verification.md#coverage-and-limitations), especially restore, certificates, DNS, monitoring and upgrade behavior.

## Account and Database Maintenance

Review the [service and exclusion checklist](authorization-audit-review.md) before upgrades and restores. Stop approval if a previous denial cannot be reproduced. Use the Request ID in Audit History to investigate missing evidence. The log messages `panel result audit unavailable` and `panel commit audit unavailable` need reconciliation against the stored decision before another write.

Check the [database upgrade notes](ARCHITECTURE.md#history-index-and-timing-columns) and verify that a backup restores into an isolated environment. Confirm that the proxy preserves the bearer header for `/api/` and the reporting cookie. Review [panel sessions](device-sessions.md) and reporting sign-ins separately. See the [maintenance FAQ](reporting-faq.md#maintenance-questions) for login loops, lock timeouts and redacted service errors.

Use [Model Timings](model-telemetry.md) to interpret missing samples and compare latency within the configured workspace. [Prompt Size Warnings](local-models.md#prompt-size-warnings) are estimates. Neither measure validates a conclusion or changes approval requirements.

## Integrated Reporting and Legacy Data

Review [Ten Upstream Safeguards](fork-differences.md#ten-upstream-safeguards) before an upgrade. Stop panel writers before [Panel Password Recovery](local-accounts.md#panel-password-recovery). Verify destination changes separately, preserve the current provider configuration during review and use only approved notification origins. See [Security and Evidence Questions](reporting-faq.md#security-and-evidence-questions) for diagnostics.

Use [Integrated Workspaces](../reporting/README.md#integrated-workspaces) in the existing panel. Check the application’s `/api/ready` result separately from sign-in, retention, role boundaries and report persistence. Check access with separate Administrator, Reviewer and Publisher accounts. Keep a second authorized Administrator available for [account recovery](local-accounts.md).

The reporting-only Docker option has been withdrawn. For an existing standalone workspace, preserve the original volume, project configuration, image IDs, workspace binding, protected credentials and verified backup. Do not attach it to the integrated application or a CI fixture. See [Legacy Reporting Database Recovery](reporting-database-migration.md) before changing the database or retiring the service.

Before deploying [version 2 reporting](assessment-review.md), back up the database and test recovery in isolation. Deploy the editor and API together. For an earlier external binding, rehearse the [account transition](local-accounts.md) on an isolated backup before changing production. Original report records remain readable in the current format. An older service cannot read a saved version 2 payload. If a rollback is needed, preserve the current database and validate a compatible service or a separate pre-upgrade restore before switching traffic. A pre-upgrade copy lacks later edits.

## 1. Startup

The remaining sections describe inherited operations for existing environments. They do not establish a supported Docker installation for this fork. See [Installation Scope](../INSTALL.md#installation-scope) and the [FAQ](reporting-faq.md#installation-faq).

For the original panel in this fork, follow [Set Up the Panel Administrator](../INSTALL.md#set-up-the-panel-administrator). The fixed username is `ARTEX`. A new installation places a one-time token in the server’s private key directory as `setup.token`. The standard Docker path is `/app/keys/setup.token`. A configured `ARTEX_JWT_KEY_DIR` takes precedence. Use the actual volume or bind mount for the running deployment. Keep access restricted to the service and its authorized operator. The token expires after one hour. Restart the unconfigured service for a fresh token.

Complete `/setup` over loopback or trusted HTTPS. Check that the token file is gone after success. If the file is missing before enrollment, check directory access and restart the service to issue a fresh token. Never send the token to a support channel. A restart cannot reset an established password. The reporting setup code is a separate credential.

From source (no embedded UI):

```bash
go run ./cmd/artex                       # backend only, 127.0.0.1:8787
cd web && npm run dev                    # UI on :5173, /api proxied to the backend
# or: ./dev.sh                           # both, plus the traffic proxy on :8788
```

The process prints one `[config] snapshot {...}` line at startup. It is the authoritative
record of the effective configuration: config path, DSN source and **redacted** DSN,
data/skill/key directories, listen address, proxy, noise profile, untrusted-output
boundary and trusted proxies. No password or token value is ever logged there.

## 2. Configuration precedence

| Setting | Resolution order | Code |
| --- | --- | --- |
| Config file | `ARTEX_CONFIG` → `./config.json` → `config.json` next to the binary | `config.Path` |
| PostgreSQL DSN | `ARTEX_PG_DSN` → `ARTEX_PG_HOST` / `ARTEX_PG_PORT` / `ARTEX_PG_USER` / `ARTEX_PG_PASSWORD` / `ARTEX_PG_DBNAME` / `ARTEX_PG_SSLMODE` → `database.dsn` → assembled `host/port/user/password/dbname` | `config.PostgresDSN` |
| Skill directory | `ARTEX_SKILL_DIR` → `skill_dir` → `<binary dir>/skills` | `config.SkillDir` |
| JWT / secret key directory | `ARTEX_JWT_KEY_DIR` → `<binary dir>` when `jwt.key` or `secret.key` is already there (installs from before `keys/` was the default) → `<binary dir>/keys` (never the browsable data dir) | `config.KeyDir` |
| Secret encryption key | `ARTEX_SECRET_KEY` → `<key dir>/secret.key` → newly generated key file | `db.InitSecrets` |
| Noise profile | `ARTEX_NOISE_PROFILE` (`off` default; `quiet`, `balanced`, `aggressive`), also settable in UI | `egress.ProfileFromEnv` |
| Untrusted-output boundary | on by default; `ARTEX_UNTRUSTED_BOUNDARY=0\|false\|off\|no` disables it | `agent/untrusted_boundary.go` |
| Persistent Python of the workers (`py_exec`) | on by default; `ARTEX_PY_EXEC=0\|false\|off\|no` removes the tool; the **Tools** page of the panel (`PUT /api/tools/py_exec`) can also switch it off or take it from the worker, the only agent that can have it | `agent/py_exec.go` |
| Trusted proxies for login rate limit | `ARTEX_TRUSTED_PROXIES` (comma-separated IPs/CIDRs; empty trusts none) | `server.ParseTrustedProxies` |
| Target user agent | `ARTEX_TARGET_USER_AGENT` (applied by non-`off` noise profiles) | `egress.ProfileByName` |
| Target backoff | on by default with traffic capture; `ARTEX_TARGET_BACKOFF=0\|false\|off\|no` disables it | `egress.NewBackoff` |
| Not-found storm | `ARTEX_NOT_FOUND_STORM` (`400` default; `0` or `off` disables it) | `traffic.NotFoundStorm` |
| Planner heartbeat floor | `ARTEX_MIN_PLAN_HEARTBEAT_S` (`600` default, at least `60`): the shortest `plan_heartbeat_seconds` a task gets. A task that sets none keeps 600 | `db.MinPlanHeartbeatSeconds` |
| Repair context of a failed proof | `ARTEX_POC_REPAIR_STEPS` (`4` default and at most, `0` = off): how often one run of an intent gets a short comparison with a normal answer when a cited proof does not carry its claim, counted per claim (class, host and route) and three times that for the whole run | `agent/poc_repair.go` |
| Hypothesis tournament | off by default. `hypothesis_branches` of the task (`0` = off for this task, `2` or `3`) -> `ARTEX_HYPOTHESIS_TOURNAMENT` (`off`, `on` = 3, `2`, `3`). Two or three workers follow one objective from different angles (protocol; identity and logic; computation and source) when the newest direction of the planner is stuck, that is when the last `ARTEX_ESCALATION_AFTER_STALLS` finished intents on its host brought no result or the last planning round queued no work on the same input, or when a verified capability one step from command execution or an administrator session lies unused after a planning round. The first branch with a finding that has bound proof traffic and no open doubt, or with the proof of a met goal, stops the others; a proof that is bound after the report is noticed within about 15 seconds. One tournament per objective, also when the planner queues the same direction again, one undecided at a time, never more branches than worker slots. The branches are ordinary intents: scope, approvals, budget and leases apply. `ARTEX_HYPOTHESIS_LLM_PROFILES` gives the branches A, B and C a model profile each (ids or exact names, comma separated; empty or `0` = the normal one) | `server/tournament.go` |
| Stall escalation | off by default. `escalation_llm_profile_id` of the task (`0` = off for this task) -> `ARTEX_ESCALATION_LLM_PROFILE` (profile id, else exact name). Once the last `ARTEX_ESCALATION_AFTER_STALLS` (`2` default, `1` to `20`) finished intents on a target host gave no verified fact or capability and no finding, new worker runs on that host use that profile, until an intent on it gives one again. The count is per target host; an intent that names no host counts for every host and is itself judged by the count of the whole task. The planner is covered too: after that many planning rounds in a row (at most 2) that queued no work on the same input, or that many whose overview carried `hypothesis_reassessment` (this count then starts again), the next round uses the profile. So a stalled task also pays the price of that profile for single planning rounds, not only for workers. A profile that is missing, cooling down or failing leaves the run on its normal profile. Each change is an `llm_switch` activity of the task | `server/stall_escalation.go` |
| Order of ready work | on by default; `ARTEX_PUCT_SCHEDULER=0\|false\|off\|no` disables it. Ready intents and the coverage cells shown first are then taken by priority and age alone. When it is on, what earlier intents gained on a host or a route, passive signals, source leads and, in `active` mode, surprises of the world model move work forward or back, without a model call. The plain order stays for a task without any of these, and has its turn after every fifth finished intent, so that nothing waits for good. An intent that the planner did not queue (a person asked for it, or the task started with it) keeps its place in the plain order: only the work ahead of it is ranked | `db.PuctSchedulerEnabled` |
| Budgets | `ARTEX_TASK_BUDGET_TOKENS` / `_TURNS`, `ARTEX_INTENT_BUDGET_TOKENS` / `_TURNS` | `agent/budget.go` |
| World model sidecar | `ARTEX_JEPA_MODE` (`off` default; `shadow`, `active`; any other value is a startup error), `ARTEX_JEPA_URL` and `ARTEX_JEPA_TOKEN` (required unless `off`; a token holding `$(` or `${` is a startup error), `ARTEX_JEPA_TIMEOUT` (`25ms`, `1ms` to `1s`), `ARTEX_JEPA_TAU_SURPRISE` (`1`) / `ARTEX_JEPA_TAU_UNCERTAIN` (`0.5`); see `docs/jepa.md` | `jepa.FromEnv` |
| World model transition archive | `ARTEX_JEPA_RECORD` (`false` default; `true` appends to `<data dir>/jepa/transitions-YYYYMMDD.jsonl`, in every mode including `off` when set explicitly) | `jepa.FromEnv` |
| Tool projection (tool RAG) | off by default in every task mode, `ctf` included; `ARTEX_TOOL_RAG=1\|true\|on\|yes` turns it on. A worker or planner with 20 tools or more then gets its essential and execution tools, its deferred and MCP tools, every custom tool, and the `ARTEX_TOOL_RAG_TOPK` (`12` default) other built-in tools that match its goal and intent best. This saves input tokens on each turn; a built-in tool that matches badly stays out of sight for that run | `agent/toolrag.go` |
| Deferred built-in tools | off by default in every task mode, `ctf` included; `ARTEX_DEFERRED_BUILTIN_TOOLS=1\|true\|on\|yes` turns it on, read at each worker run. A worker then gets the specialised built-in tools by name only and loads a schema when it needs one, as with MCP tools: `ghidra_*`, `ingest_bbot`, `ingest_scan_output`, `ingest_android_surface`, `ingest_source_surface`, `traffic_object_flow`, `traffic_blind_diff`, `traffic_ai_surface`, `diff_identity`, `cve_lookup`, `knowledge_lookup`. Every other built-in tool stays in sight, and a custom tool follows its own deferred setting. Tool RAG then leaves the worker alone, so the list no longer depends on the intent; the planner keeps tool RAG. With tool RAG off, all workers of a task get the same list anyway, and this option makes it shorter, not more stable: in a worker request without MCP servers and custom tools it got 13 to 20 KB shorter, out of about 115 KB, depending on how many Ghidra tools it held, while the prompt grew by about 1 KB. The cost: the first use of such a tool takes an extra turn to load it, and calls through `ExecuteExtraTool` run one at a time | `agent/deferred_builtin.go` |
| OpenTelemetry traces | off unless `OTEL_EXPORTER_OTLP_ENDPOINT` or `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` is set (Compose passes these from `.env`); `OTEL_SDK_DISABLED=true` always wins. OTLP/HTTP only (`http/protobuf`, usually port 4318): a gRPC endpoint (port 4317, `OTEL_EXPORTER_OTLP_PROTOCOL=grpc`) does not work. Exports one `chat {model}` span per LLM call and one `execute_tool {tool}` span per catalog tool call. `OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_RESOURCE_ATTRIBUTES` and `OTEL_SERVICE_NAME` (`artex`) apply as usual. Reply text and tool arguments/results only with `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT=SPAN_ONLY` or `SPAN_AND_EVENT` (`NO_CONTENT` default); model reasoning also needs `ARTEX_OTEL_CAPTURE_REASONING=true`. Attribute values capped by `OTEL_ATTRIBUTE_VALUE_LENGTH_LIMIT` (`16384` when unset or invalid) | `telemetry.Init` |
| Live model judge test | `ARTEX_REVIEW_LIVE_CONFIG` (opt-in integration test only) | `server/intercept_live_test.go` |

Agent profiles, providers, notifications and other runtime settings live in the database
and are edited in **System → LLM / Settings / Notify**, not in `config.json`.

## 3. Backup and restore

```bash
scripts/backup.sh                       # database dump only, 14 rotations
scripts/backup.sh --with-data --keep 30 # also archive the data/ bind mount
```

The script checks the compressed files in a private staging directory named
`.artex-backup.lock` under the output directory. A second run targeting the same
directory exits while this lock exists. After a hard stop, confirm that no
backup is running before removing the leftover lock directory and its contents.

With `--with-data`, the script publishes the data archive first and the database
dump last. Select the dump first and use its timestamp to find the matching
archive. Rotation keeps archives for retained dumps ahead of unpaired archives,
including any left by a hard stop between the two renames.

The dump runs inside the `postgres` compose service, so no host `psql` is needed. Restore into an empty database:

```bash
gunzip -c backups/artex-db-<ts>.sql.gz | docker compose exec -T postgres \
  sh -c 'exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Back up the key directory as well: without it, JWTs cannot be verified and sealed
secrets cannot be decrypted. Keep it outside the database backup but under the same
access controls.

Schema migrations are forward-only (`db/migrations/`, rules in `db/db.go`): there are
no down migrations. An older binary refuses to start against a database that has a
migration it does not ship. To roll back an upgrade, take a dump before upgrading,
then restore that dump into an empty database and start the previous release.

When rehearsing a restore with v0.7.0, keep the ARTEX server stopped if the restored
tasks and integrations must stay idle. This release has no read-only console mode.
During startup the server starts the scheduler, restores eligible tasks,
and starts tool discovery for enabled MCP servers with an empty tool cache.
To verify saved records without starting this work, inspect the restored PostgreSQL
copy in a read-only transaction.

## 4. Key rotation

- **`jwt.key`** — signing key for the 7-day HS256 session tokens. Replacing it
  invalidates panel tokens after all replicas load the new key. Reporting sessions are separate. Existing key files
  are never overwritten by startup (`loadOrCreateJWTKey`).
- **`secret.key`** (or `ARTEX_SECRET_KEY`) — AES-256-GCM key for API keys, MCP env,
  task credentials and captured auth headers. Startup never overwrites an existing key.
  If it changes, values sealed under the old key cannot be decrypted (the code returns
  an error rather than leaking ciphertext as plaintext). Re-enter those secrets in the
  UI, or keep the previous key available until the migration is complete.

Plan a maintenance window. Follow [Panel Key Rotation](#panel-key-rotation) and confirm the database commit and both file replacements before reopening the panel.

## 5. Diagnostics and local verification

- `GET /api/health` — liveness, build version and provider health.
- `GET /api/logs`, `GET /api/logs/stream` — live backend log sink; the UI shows it under
  **System → Logs**. The startup snapshot line is here too.
- At startup the log sink allows five seconds to restore the last 100 rows.
  If stderr reports `[logsink] db restore`, the live stream still works and
  the writer continues with queued entries. Each database insert has its own
  five-second deadline. Match `[logsink] db write: timeout seq=…` or
  `[logsink] db write: failed seq=…` to the live entry's `seq` within the same
  process. Only `db_id` survives a restart. A timed-out insert may already
  have committed, so the writer skips retries to avoid duplicate rows.
  A full queue or shutdown can also leave gaps in persisted history.
- `GET /api/logs/history` returns persisted entries oldest first. Use the first
  entry's `db_id` as `before` to read the next older page while `has_more` is true.
  The database read has a five-second timeout, including time spent waiting for
  a connection. HTTP 504 indicates a timeout. For HTTP 500, check server stderr
  for `[logsink] history read`. Disconnecting cancels the read.
- `scripts/verify.sh` — reproduces the CI checks locally (gofmt, build, vet, tests,
  web type-check and unit tests, shellcheck, python checks). `--full` adds `-race` and
  the web static build; `--go-only` / `--web-only` narrow the run.
- `./scripts/backup.sh --help` — backup options.

When Postgres is not configured, database-dependent tests skip themselves; that is
expected. Set `ARTEX_PG_DSN` to run them. CI uses `go test -p 1 ./...` because test
packages share a Postgres service and use suffixed per-package databases
(`SuffixTestDatabase`).

## Panel Key Rotation

Panel key rotation changes `jwt.key` and `secret.key` for installations that use key files. It also re-encrypts supported PostgreSQL secrets, increments the panel password version and revokes panel session rows. [Assurance Center accounts and sessions](local-accounts.md) are separate. Rotation does not change account passwords, revoke external API keys or remove old secrets from backups.

### Check the Migration History

1. Identify the deployed panel revision, database, key directory and every replica. Confirm the correct database independently. Identical migration histories can belong to different installations.
2. Use the helper and executable from the same reviewed ARTEX 2.0 revision. Select the executable explicitly with `--artex-bin` or `ARTEX_BIN`. Without either, the helper tries `artex` on `PATH` and then the source checkout. A source fallback can compile code, so use a pinned executable for maintenance.
3. Use a private administrator environment with `ARTEX_PG_DSN`, component database settings or a protected `ARTEX_CONFIG`. Keep connection strings out of command arguments, process listings, logs and tickets. An installation using `ARTEX_SECRET_KEY` needs its own coordinated secret-store procedure. The file helper refuses that override.
4. With `ARTEX_BIN` set to the matching executable, run the read-only check. It does not stage keys, initialise a database or apply migrations.

```bash
scripts/rotate-secrets.sh --check --artex-bin "$ARTEX_BIN"
```

A match confirms the recorded migration names, checksums and dependencies. It cannot prove that the target is correct, that the physical schema is intact, or that the current key decrypts stored values. The helper checks again before staging files and the database checks the history under the migration lock before writes.

| Result | Action |
| --- | --- |
| History matches | Continue only after confirming the database identity and a tested recovery point. |
| Incompatible history or older executable | Stop. The selected binary may lack applied migrations, or the ledger may be inconsistent. Verify the revision and database. Never edit the ledger to force a match. |
| Pending migrations | Use the matching revision or arrange a separate, backed-up upgrade. Older helpers could silently apply migrations before a rotation failure and leave the old panel unable to restart. |
| Check unavailable or unsupported | Verify access, connectivity, migration table permissions and executable support for `-check-rotation`. A failed check leaves the original keys in use. Restarting alone cannot complete a rotation. |

### Rotate and Verify

Stop every panel writer and replica. Take a protected database backup paired with its current key files and rehearse recovery in isolation. Verify that `ARTEX_JWT_KEY_DIR` points to the real private key directory used by this deployment. Run the following command as its owner only during the approved maintenance window.

```bash
scripts/rotate-secrets.sh --artex-bin "${ARTEX_BIN:?Set the matching executable}" \
  --key-dir "${ARTEX_JWT_KEY_DIR:?Set the panel key directory}"
```

The database update commits in one transaction. The helper then publishes each file with a separate rename, using directory mode `0700` and file mode `0600`. The database commit and file replacements are separate operations. Require exit status zero and confirmation of both database rotation and key replacement before distributing the matched files securely and restarting all replicas. Check that a previous panel session is rejected, fresh sign-in works and protected settings are readable without displaying their values.

### Recover From Interrupted Rotation

A nonzero exit after staging can mean that a database commit completed but its acknowledgment was lost, or that only one file changed. Keep the panel stopped. Preserve the original backup, current files and any `.rotation-pending` directory together under restricted access. Do not discard the directory or start another rotation to suppress the warning. Reconcile database and file generations using an isolated copy. If the state is uncertain, restore the verified database and its matching keys together and reconcile subsequent writes before resuming service. Restored sessions may become valid again. Revoke them and complete the incident response before restoring network access.

The `--files-only` option skips all database checks, re-encryption and session revocation. Reserve it for isolated file provisioning. Replacing keys this way on an existing database can make secrets unreadable. Never use it as a workaround for a failed compatibility check.
