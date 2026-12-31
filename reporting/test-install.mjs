// Disposable reporting fixture for integration tests. No site URL or operational secrets are accepted.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const check = process.argv[2];
const modes = ["--auth", "--recovery", "--integrated", "--upgrade", "--migration", "--rbac", "--load", "--tls"];
if (process.argv.length > 3 || (check !== undefined && !modes.includes(check))) {
  throw new Error("Usage: node reporting/test-install.mjs [" + modes.join(" | ") + "]");
}
const id = "artexqa" + randomBytes(8).toString("hex");
const image = "artex-reporting-qa:" + id;
const dbImage = "artex-reporting-db:" + id;
const origin = "https://review.example";
const port = await new Promise((resolve, reject) => {
  const server = createServer();
  server.on("error", reject);
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    server.close(() => resolve(address.port));
  });
});
const dir = mkdtempSync(join(tmpdir(), id + "-"));
const env = { ...process.env, REPORTING_SECRETS_DIR: dir, ARTEX_REPORT_PORT: String(port),
  ARTEX_QA_REPORT_IMAGE: image, ARTEX_QA_DATABASE_IMAGE: dbImage };
const fixture = "testing/fixtures/reporting/";
const run = (bin, args, capture = false) => execFileSync(bin, args, {
  cwd: root, env, stdio: ["ignore", capture ? "pipe" : "inherit", "inherit"], encoding: "utf8",
});
const docker = (...args) => run("docker", args);
const composeArgs = (mode, ...args) => ["compose", "-p", id + mode, "-f",
  fixture + (mode === "preview" ? "preview.yml" : "managed.yml"), ...args];
const compose = (mode, ...args) => docker(...composeArgs(mode, ...args));
const password = () => randomBytes(24).toString("hex");
// The enclosing temporary directory is private. Mounted files need to be readable
// by the different database and application UIDs even with a restrictive umask.
function put(name, value) {
  const file = join(dir, name);
  writeFileSync(file, value);
  chmodSync(file, 0o644);
}

// Model the TLS proxy on loopback. Never reuse a socket across container replacement.
function api(path, status, body, cookie) {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: "127.0.0.1", port, path: "/api/assurance/" + path, method: body ? "POST" : "GET",
      agent: false, signal: AbortSignal.timeout(15000),
      headers: { Host: "review.example", Origin: origin, "X-Forwarded-Proto": "https",
        "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    }, res => {
      let text = "";
      res.setEncoding("utf8");
      res.on("error", reject);
      res.on("data", chunk => { text += chunk; });
      res.on("end", () => {
        if (res.statusCode !== status) return reject(new Error(path + " returned " + res.statusCode + ", expected " + status));
        resolve({ text, cookie: res.headers["set-cookie"]?.[0] });
      });
    });
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}
async function login(username, password, newPassword) {
  const { cookie } = await api("login", 204, { username, password, newPassword });
  assert.ok(cookie?.startsWith("__Host-art-assurance=") && /; Secure/i.test(cookie) && /; HttpOnly/i.test(cookie) &&
    /; SameSite=Strict/i.test(cookie) && /; Path=\/(;|$)/i.test(cookie) && !/; Domain=/i.test(cookie),
    "Missing session cookie protections");
  return cookie.split(";")[0];
}
const session = async cookie => JSON.parse((await api("access", 200, undefined, cookie)).text);
const managed = (...args) => compose("managed", ...args);
const start = (mode, ...services) => compose(mode, "up", "--no-build", "--wait", "--wait-timeout", "120", "-d", ...services);

function setupCode() {
  const user = process.getuid ? ["--user", process.getuid() + ":" + process.getgid()] : ["--user", "0:0"];
  const code = run("docker", ["run", "--rm", "--network", "none", "--read-only", "--log-driver", "none",
    ...user, "--mount", "type=bind,source=" + dir + ",target=/setup", image,
    "-setup-admin", "/setup/bootstrap_verifier", "-workspace", id], true).trim();
  assert.ok(code.length > 15, "Missing setup code");
  chmodSync(join(dir, "bootstrap_verifier"), 0o644);
  return code;
}

// Emit no database rows. Only a single true result satisfies an assertion.
function checkDatabase(mode, sql, message, write = false) {
  const options = write ? [] : ["-e", "PGOPTIONS=-c default_transaction_read_only=on"];
  const args = composeArgs(mode, "exec", "-T", ...options, "database", "psql",
    "-XqAtw", "-U", "reports", "-d", "reports", "-v", "ON_ERROR_STOP=1", "-c", sql);
  assert.ok(run("docker", args, true).trim() === "t", message);
}

async function enroll(admin, username, role) {
  const first = password(), permanent = password();
  await api("accounts", 204, { action: "create", username, role, password: first }, admin);
  await api("login", 428, { username, password: first });
  const cookie = await login(username, first, permanent);
  const access = await session(cookie);
  assert.equal(access.role, role);
  assert.ok(access.accountId);
  await api("accounts", role === "Administrator" ? 200 : 403, undefined, cookie);
  return { username, permanent, cookie, id: access.accountId };
}

async function verifyAuthentication(code) {
  assert.equal((await session()).setupRequired, true);
  // Age just the disposable rows instead of sleeping through the expiry windows.
  checkDatabase("managed", `UPDATE assurance_accounts SET setup_expires_at=now()-interval '1 second'
    WHERE username='admin' AND setup_expires_at BETWEEN now()+interval '55 minutes' AND now()+interval '1 hour'
    RETURNING true`, "Expected a fresh one-hour setup code", true);
  const permanent = password();
  await api("login", 401, { username: "admin", password: code, newPassword: permanent });
  managed("down");
  rmSync(join(dir, "bootstrap_verifier"));
  const fresh = setupCode();
  start("managed");
  await api("login", 401, { username: "admin", password: code, newPassword: permanent });
  await api("login", 428, { username: "admin", password: fresh });
  const admin = await login("admin", fresh, permanent);
  const adminId = (await session(admin)).accountId;
  assert.ok(adminId);
  await api("login", 401, { username: "admin", password: fresh });
  await api("accounts", 403, { action: "reset", id: adminId, password: password() }, admin);
  const reviewer = await enroll(admin, "qa-reviewer", "Reviewer");
  const { username } = reviewer;
  const second = await login(username, reviewer.permanent);
  assert.ok(reviewer.cookie !== second, "Expected separate sessions");
  await api("password", 400, { password: reviewer.permanent, newPassword: "short" }, reviewer.cookie);
  await api("password", 400, { password: reviewer.permanent, newPassword: reviewer.permanent }, reviewer.cookie);
  await api("engagements", 200, undefined, second);
  const rotated = password();
  await api("password", 204, { password: reviewer.permanent, newPassword: rotated }, reviewer.cookie);
  for (const old of [reviewer.cookie, second]) {
    assert.equal((await session(old)).authenticated, false);
    await api("engagements", 401, undefined, old);
  }
  await api("login", 401, { username, password: reviewer.permanent });
  const expiring = await login(username, rotated);
  await api("engagements", 200, undefined, expiring);
  checkDatabase("managed", `UPDATE assurance_sessions s SET expires_at=now()-interval '1 second'
    FROM assurance_accounts a WHERE a.id=s.actor AND a.username='qa-reviewer'
    AND s.expires_at BETWEEN now()+interval '28 minutes' AND now()+interval '31 minutes'
    RETURNING true`, "Expected one 30-minute reviewer session", true);
  await api("engagements", 401, undefined, expiring);
  const manage = action => api("accounts", 204, { action, id: reviewer.id }, admin);
  const revoked = await login(username, rotated);
  await manage("revoke");
  await api("engagements", 401, undefined, revoked);
  const disabled = await login(username, rotated);
  await manage("disable");
  await api("login", 401, { username, password: rotated });
  await manage("enable");
  await api("engagements", 401, undefined, disabled);
  await api("engagements", 200, undefined, await login(username, rotated));

  // Recovery must require another administrator and a new permanent password.
  const backup = await enroll(admin, "qa-second-admin", "Administrator");
  const temporary = password();
  await api("accounts", 204, { action: "reset", id: adminId, password: temporary }, backup.cookie);
  await api("accounts", 401, undefined, admin);
  await api("login", 401, { username: "admin", password: permanent });
  await api("login", 428, { username: "admin", password: temporary });
  assert.equal(Boolean((await session()).setupRequired), false);
  const recovered = await login("admin", temporary, password());
  await api("login", 401, { username: "admin", password: temporary });
  assert.equal((await session(recovered)).accountId, adminId);
  await api("accounts", 200, undefined, recovered);
  console.log("Passed setup renewal, password rotation, expiry, revocation, reactivation and second-administrator recovery.");
}

async function verifyRoles(code) {
  const admin = await login("admin", code, password());
  const reviewer = await enroll(admin, "qa-author", "Reviewer");
  const publisher = await enroll(admin, "qa-approver", "Publisher");
  const { data } = JSON.parse(readFileSync(join(root, "internal/assurance/testdata/harbor.json"), "utf8"));
  const saved = await change(reviewer.cookie, { id: "0", revision: 0 }, "save", { data });
  const path = "engagements/" + saved.id;
  await api("accounts", 401);
  await api(path, 401);
  for (const role of ["Executive", "Auditor"]) {
    await api("accounts", 400, { action: "create", username: "qa-extra", role, password: password() }, admin);
  }
  for (const member of [reviewer, publisher]) {
    await api(path, 200, undefined, member.cookie);
    await api("accounts", 403, { action: "role", id: member.id, role: "Administrator" }, member.cookie);
    await api("accounts", 403, { action: "disable", id: reviewer.id }, member.cookie);
    await change(member.cookie, saved, "export", {}, 403);
  }
  await api(path, 403, undefined, admin);
  await change(admin, saved, "save", { data }, 403);
  await change(publisher.cookie, saved, "save", { data }, 403);
  await change(publisher.cookie, saved, "submit", { attest: true }, 403);
  await change(reviewer.cookie, saved, "accept", {}, 403);
  const accepted = await change(publisher.cookie, saved, "accept");
  const submitted = await change(reviewer.cookie, accepted, "submit", { attest: true });
  await change(reviewer.cookie, submitted, "approve", { attest: true }, 403);
  const approved = await change(publisher.cookie, submitted, "approve", { attest: true });
  const history = path + "/approvals";
  await api(history, 401);
  await api(history, 403, undefined, admin);
  const entries = JSON.parse((await api(history, 200, undefined, reviewer.cookie)).text);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].sharedAdministrator, true);
  assert.equal(entries[0].revision, approved.revision);
  assert.match(entries[0].sha256, /^[a-f0-9]{64}$/);
  assert.ok(!("report" in entries[0]));
  await api(history + "/" + approved.revision, 403, undefined, reviewer.cookie);
  await change(reviewer.cookie, approved, "export", {}, 403);
  await change(publisher.cookie, approved, "reopen", {}, 403);
  await change(publisher.cookie, approved, "export");
  checkDatabase("managed", `SELECT (SELECT count(*) FROM assurance_accounts WHERE enabled)=3
    AND (SELECT count(*) FROM assurance_accounts WHERE role='Administrator')=1
    AND (SELECT count(DISTINCT role) FROM assurance_events WHERE outcome='denied')=3
    AND (SELECT stage='approved' AND revision=4 FROM assurance_engagements)`,
    "Unexpected account or report mutations, or missing role denial audit");
  console.log("Passed anonymous access, role boundaries, approval separation, export restrictions and denial auditing.");
}

// Seed only the supported two-migration predecessor. Its explicit offline
// enrollment marker is required before upgrading to local password accounts.
function prepareUpgrade() {
  start("managed", "database");
  let legacy = "CREATE TABLE reporting_schema (filename text PRIMARY KEY, checksum text NOT NULL);\n";
  for (const file of ["assurance_governance.sql", "engagement_reports.sql"]) {
    const sql = readFileSync(join(root, "db/migrations", file), "utf8").replaceAll("\r\n", "\n");
    const hash = createHash("sha256").update(sql).digest("hex");
    legacy += sql + "\nINSERT INTO reporting_schema VALUES ('" + file + "','" + hash + "');\n";
  }
  checkDatabase("managed", legacy + `
    INSERT INTO assurance_workspace (workspace, tenant, client, audience) VALUES ('${id}','local','enrolling','v1');
    INSERT INTO assurance_events (workspace, actor, role, action, outcome)
      VALUES ('${id}','fixture','Reviewer','previous_install','retained');
    SELECT to_regclass('public.assurance_accounts') IS NULL AND (SELECT count(*) FROM reporting_schema)=2`,
    "Failed to seed the predecessor schema", true);
  if (check !== "--migration") return;
  // Fail the migration ledger insert *after* the real approval DDL. A partial
  // commit would leave the new table behind and break a subsequent retry.
  checkDatabase("managed", `ALTER TABLE reporting_schema ADD CONSTRAINT qa_rollback
    CHECK (filename <> 'engagement_approvals.sql'); SELECT true`, "Failed to install the rollback fixture", true);
  const failed = spawnSync("docker", composeArgs("managed", "run", "--rm", "--no-deps", "-T", "reports"),
    { cwd: root, env, encoding: "utf8", timeout: 45000 });
  assert.ok(failed.status === 1 && (failed.stdout + failed.stderr).includes("Reporting database unavailable."),
    "Expected the reporting process to reject a failed migration");
  checkDatabase("managed", `SELECT to_regclass('public.assurance_accounts') IS NULL
    AND to_regclass('public.assurance_approvals') IS NULL
    AND NOT EXISTS (SELECT FROM information_schema.columns WHERE table_name='assurance_engagements' AND column_name='legacy_approval')
    AND (SELECT count(*) FROM reporting_schema)=2
    AND (SELECT client='enrolling' FROM assurance_workspace)
    AND (SELECT count(*) FROM assurance_events WHERE action='previous_install')=1`,
    "A failed upgrade left partial schema changes");
  checkDatabase("managed", "ALTER TABLE reporting_schema DROP CONSTRAINT qa_rollback; SELECT true",
    "Failed to release the rollback fixture", true);
  console.log("Passed failed-migration rejection and transactional DDL rollback.");
}

async function verifyUpgrade(code) {
  assert.equal((await session()).setupRequired, true);
  const permanent = password();
  const first = await session(await login("admin", code, permanent));
  assert.equal(first.role, "Administrator");
  put("bootstrap_verifier", "");
  managed("down");
  start("managed");
  const again = await session(await login("admin", permanent));
  assert.ok(first.accountId && first.accountId === again.accountId && again.workspace === id);
  checkDatabase("managed", `SELECT (SELECT count(*) FROM reporting_schema)=4
    AND to_regclass('public.assurance_approvals') IS NOT NULL
    AND (SELECT count(*) FROM assurance_accounts)=1
    AND (SELECT client='password' FROM assurance_workspace)
    AND (SELECT count(*) FROM assurance_events WHERE action='previous_install' AND outcome='retained')=1`,
    "Upgrade or reinstallation changed earlier data or duplicated enrollment");
  console.log("Passed in-place upgrade from the pre-account schema, enrollment, retained data and idempotent restart.");
}

async function change(cookie, { id, revision }, action, extra = {}, status = 200) {
  const { text } = await api("engagements", status, { id, revision, action, ...extra }, cookie);
  if (status !== 200) return;
  const result = JSON.parse(text);
  if (action !== "export") {
    assert.equal(result.revision, revision + 1, action + " must create exactly one revision");
    if (id !== "0") assert.equal(result.id, id);
  }
  return result;
}

async function verifyRelease(cookie, approved, release) {
  const exported = await change(cookie, approved, "export");
  // Compare the entire object to catch extra private fields at any depth.
  const expected = { ...release, revision: approved.revision, approved: approved.updated };
  assert.ok(isDeepStrictEqual(exported, expected), "Release differs from the approved public fixture");
}

// Standalone keeps audit history off HTTP. Read just one boolean over the
// disposable database's local socket, without credentials or record contents.
function verifyReleaseAudit(mode) {
  const sql = `SELECT count(*) FILTER (WHERE e.outcome='approve') = 1
    AND count(*) FILTER (WHERE e.outcome='export') = 2
    AND count(DISTINCT e.actor) = 1
    AND bool_and(e.role='Publisher' AND e.actor <> ALL(r.contributors))
    FROM assurance_engagements r JOIN assurance_events e ON e.workspace=r.workspace
      AND e.action='engagement:' || r.id || ':' || r.revision
    WHERE r.stage='approved' AND e.outcome IN ('approve','export')`;
  checkDatabase(mode, sql, "Missing or inconsistent release audit history");
}

// Keep the backup in memory. Do not log dump data, error output or session rows.
// The destination is a separate project and volume, never an existing instance.
function restoreBackup() {
  managed("stop", "reports");
  checkDatabase("managed", "SELECT EXISTS (SELECT FROM assurance_sessions)", "Expected live sessions before backup");
  const transfer = (mode, tool, args, input, invalid = false) => {
    const result = spawnSync("docker", composeArgs(mode, "exec", "-T", "database", tool,
      "-U", "reports", "-w", "-d", "reports", "--no-owner", "--no-privileges", ...args),
      { cwd: root, env, input, stdio: ["pipe", "pipe", "pipe"], timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
    if (invalid) {
      assert.ok(result.status === 1 && result.stderr.toString().includes("pg_restore: error:"),
        "An invalid backup must fail with a PostgreSQL restore error");
      return;
    }
    if (result.status !== 0) throw new Error(tool + " failed in disposable " + mode + " database");
    return result.stdout;
  };
  const dump = transfer("managed", "pg_dump", ["-Fc", "--exclude-table-data=public.assurance_sessions"]);
  try {
    assert.ok(dump.subarray(0, 5).toString() === "PGDMP", "Missing PostgreSQL archive");
    start("restored", "database");
    checkDatabase("restored", "SELECT NOT EXISTS (SELECT FROM pg_tables WHERE schemaname='public')",
      "Recovery database is not empty");
    const options = ["--single-transaction", "--exit-on-error"];
    transfer("restored", "pg_restore", options, dump.subarray(0, Math.floor(dump.length / 2)), true);
    checkDatabase("restored", "SELECT NOT EXISTS (SELECT FROM pg_tables WHERE schemaname='public')",
      "Truncated backup left a partial restore");
    console.log("Passed truncated backup rejection and empty destination verification.");
    transfer("restored", "pg_restore", options, dump);
  } finally {
    dump.fill(0);
  }
  checkDatabase("restored", `SELECT (SELECT count(*) FROM reporting_schema)=4
    AND EXISTS (SELECT FROM assurance_approvals WHERE sha256=encode(sha256(convert_to(report, 'UTF8')), 'hex'))
    AND (SELECT count(*) FROM assurance_accounts)=3
    AND NOT EXISTS (SELECT FROM assurance_sessions)
    AND EXISTS (SELECT FROM assurance_engagements WHERE stage='approved')
    AND EXISTS (SELECT FROM assurance_events WHERE outcome='approve')`, "Incomplete restore or old sessions restored");
  // Real service startup checks the migration checksums before serving requests.
  start("restored");
}

async function verifyManaged(code) {
  assert.equal((await session()).setupRequired, true);
  const permanent = password();
  const admin = await login("admin", code, permanent);
  assert.equal((await session(admin)).role, "Administrator");
  await api("login", 401, { username: "admin", password: code });
  await api("engagements", 403, undefined, admin);
  const author = await enroll(admin, "qa-reviewer", "Reviewer");
  const peer = await enroll(admin, "qa-publisher", "Publisher");
  const reviewer = author.cookie, publisher = peer.cookie;
  assert.notEqual(author.id, peer.id);
  const { data, release } = JSON.parse(readFileSync(join(root, "internal/assurance/testdata/harbor.json"), "utf8"));
  const initial = { id: "0", revision: 0 }, attest = { attest: true };
  await change(publisher, initial, "save", { data }, 403);
  const saved = await change(reviewer, initial, "save", { data: { ...data, scope: "Preliminary exercise scope." } });
  assert.equal(saved.name, "Harbor Relay");
  assert.equal(saved.stage, "draft");
  await change(publisher, saved, "export", {}, 403);
  await change(reviewer, saved, "accept", {}, 403);
  await change(reviewer, saved, "submit", attest, 400);
  const accepted = await change(publisher, saved, "accept");
  assert.equal(accepted.accepted, true);
  await change(reviewer, accepted, "submit", {}, 403);
  const pending = await change(reviewer, accepted, "submit", attest);
  const returned = await change(publisher, pending, "return", { reason: "wording" });
  assert.equal(returned.stage, "returned");
  assert.equal(returned.reason, "wording");
  const revised = await change(reviewer, returned, "save", { data });
  assert.equal(revised.accepted, false);
  const handoff = await change(publisher, revised, "accept");
  const submitted = await change(reviewer, handoff, "submit", attest);
  assert.equal(submitted.stage, "submitted");
  await change(publisher, pending, "approve", attest, 409);
  await change(publisher, submitted, "approve", {}, 403);
  await change(reviewer, submitted, "approve", attest, 403);
  await change(publisher, submitted, "export", {}, 403);

  // Changing roles must revoke existing sessions and preserve contributor history.
  const setRole = role => api("accounts", 204, { action: "role", id: author.id, role }, admin);
  await setRole("Publisher");
  assert.equal((await session(reviewer)).authenticated, false);
  const promoted = await login(author.username, author.permanent);
  assert.equal((await session(promoted)).role, "Publisher");
  await change(promoted, submitted, "approve", attest, 403);
  await setRole("Reviewer");
  assert.equal((await session(promoted)).authenticated, false);
  const approved = await change(publisher, submitted, "approve", attest);
  assert.equal(approved.stage, "approved");
  assert.equal(approved.contributed, false);
  assert.ok(Number.isFinite(Date.parse(approved.updated)));
  await verifyRelease(publisher, approved, release);
  await api("logout", 204, {}, publisher);
  assert.equal((await session(publisher)).authenticated, false);
  console.log("Passed enrollment, role revocation, handoff, return, independent approval and public export.");
  put("bootstrap_verifier", "");
  const recovered = check === "--recovery";
  if (recovered) {
    restoreBackup();
    await api("accounts", 401, undefined, admin);
  } else {
    managed("down");
    start("managed");
  }
  assert.equal(Boolean((await session()).setupRequired), false);
  const owner = await login("admin", permanent);
  assert.equal((await session(owner)).role, "Administrator");
  const reader = await login(author.username, author.permanent);
  const republisher = await login(peer.username, peer.permanent);
  assert.equal((await session(reader)).accountId, author.id);
  assert.equal((await session(republisher)).accountId, peer.id);
  const list = JSON.parse((await api("engagements", 200, undefined, reader)).text);
  const { id, name, stage, revision, updated } = approved;
  assert.ok(isDeepStrictEqual(list, [{ id, name, stage, revision, updated }]), "Unexpected report list after restart");
  const record = JSON.parse((await api("engagements/" + id, 200, undefined, republisher)).text);
  assert.ok(isDeepStrictEqual(record, approved), "Approved record changed after restart");
  // Internal review material survives in storage, never in the client release.
  const privateRecord = data.events.find(event => event.publish === false);
  assert.ok(privateRecord && record.data.events.some(event =>
    event.id === privateRecord.id && event.publish === false && event.summary === privateRecord.summary));
  assert.equal(record.data.findings[0].draft, data.findings[0].draft);
  assert.equal(record.data.operations.authority, data.operations.authority);
  await change(reader, record, "export", {}, 403);
  await verifyRelease(republisher, record, release);
  await api("engagements/" + id, 403, undefined, owner);
  // The integrated panel's audit API is outside the standalone app.
  await api("audit", 404, undefined, owner);
  await api("audit", 404, undefined, reader);
  verifyReleaseAudit(recovered ? "restored" : "managed");
  const reopened = await change(reader, record, "reopen");
  assert.equal(reopened.stage, "draft");
  const archived = JSON.parse((await api("engagements/" + id + "/approvals/" + revision, 200, undefined, republisher)).text);
  assert.equal(archived.sharedAdministrator, true);
  assert.ok(isDeepStrictEqual(archived.report, { ...release, revision, approved: updated }),
    "Reopening changed the approved client projection");
  await change(republisher, reopened, "export", {}, 403);
  await change(republisher, record, "export", {}, 409);
  if (recovered) {
    checkDatabase("managed", "SELECT stage='approved' FROM assurance_engagements", "Recovery changed the source");
    console.log("Passed logical backup, empty-volume restore, schema validation, session exclusion and source isolation.");
  }
  console.log("Passed revision, private record, public export and audit persistence, and reopened report restrictions.");
}

let built = false, builtDB = false;
try {
  docker("build", ...(check ? [] : ["--no-cache"]), "-f", fixture + "Dockerfile", "-t", image, ".");
  built = true;
  if (!check) {
    try {
      compose("preview", "up", "--no-build", "-d", "--wait", "--wait-timeout", "90");
      run(process.execPath, ["reporting/verify-help.mjs"]);
    } finally {
      compose("preview", "down");
    }
  }
  put("database_password", password());
  put("postgres_admin", password());
  put("accounts.json", JSON.stringify({ workspace: id, origin, bootstrap_verifier_file: "/run/secrets/bootstrap_verifier",
    review_retention_days: 90, audit_retention_days: 365 }));
  managed("build", "database");
  builtDB = true;
  const code = setupCode();
  try {
    const upgrade = check === "--upgrade" || check === "--migration";
    if (upgrade) prepareUpgrade();
    start("managed");
    if (check === "--auth") await verifyAuthentication(code);
    else if (upgrade) await verifyUpgrade(code);
    else if (check === "--rbac") await verifyRoles(code);
    else if (check === "--integrated") {
      const { verifyManagedUI } = await import("./qa/managed.mjs");
      await verifyManagedUI(port, code);
      checkDatabase("managed", `SELECT (SELECT count(*) FROM assurance_accounts WHERE NOT must_change)=2
        AND (SELECT payload->>'name'='QA Release Review' AND revision=1 FROM assurance_engagements)
        AND NOT EXISTS (SELECT FROM assurance_sessions)`, "UI did not persist the draft or complete sign-out");
      console.log("Passed HTTPS browser setup, account creation, password change, persisted draft and sign-out.");
    } else if (check === "--load" || check === "--tls") {
      const { verify } = await import("../testing/release/reliability/check.mjs");
      await verify({ check, port, code });
    } else await verifyManaged(code);
  } finally {
    try {
      if (check === "--recovery") compose("restored", "down", "--volumes");
    } finally {
      managed("down", "--volumes");
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
  if (builtDB) docker("image", "rm", dbImage);
  if (built) docker("image", "rm", image);
}
