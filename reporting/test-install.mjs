// End-to-end test of disposable reporting installations. No site URL or operational secrets are accepted.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const id = "artexqa" + randomBytes(8).toString("hex");
const image = "artex-reporting:" + id;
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
const env = { ...process.env, REPORTING_SECRETS_DIR: dir, ARTEX_REPORT_PORT: String(port) };
const run = (bin, args, capture = false) => execFileSync(bin, args, {
  cwd: root, env, stdio: ["ignore", capture ? "pipe" : "inherit", "inherit"], encoding: "utf8",
});
const docker = (...args) => run("docker", args);
const override = join(dir, "override.json");
const composeArgs = (mode, ...args) => ["compose", "-p", id + mode, "-f",
  mode === "preview" ? "compose.reporting.yml" : "compose.reporting-managed.yml",
  "-f", override, ...args];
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
  assert.ok(cookie && /; Secure/i.test(cookie) && /; HttpOnly/i.test(cookie) && /; SameSite=(Strict|Lax)/i.test(cookie),
    "Missing session cookie protections");
  return cookie.split(";")[0];
}
const session = async cookie => JSON.parse((await api("access", 200, undefined, cookie)).text);
const managed = (...args) => compose("managed", ...args);

async function enroll(admin, username, role) {
  const first = password(), permanent = password();
  await api("accounts", 204, { action: "create", username, role, password: first }, admin);
  await api("login", 428, { username, password: first });
  const cookie = await login(username, first, permanent);
  const access = await session(cookie);
  assert.equal(access.role, role);
  assert.ok(access.accountId);
  await api("accounts", 403, undefined, cookie);
  return { username, permanent, cookie, id: access.accountId };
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
function verifyReleaseAudit() {
  const sql = `SELECT count(*) FILTER (WHERE e.outcome='approve') = 1
    AND count(*) FILTER (WHERE e.outcome='export') = 2
    AND count(DISTINCT e.actor) = 1
    AND bool_and(e.role='Publisher' AND e.actor <> ALL(r.contributors))
    FROM assurance_engagements r JOIN assurance_events e ON e.workspace=r.workspace
      AND e.action='engagement:' || r.id || ':' || r.revision
    WHERE r.stage='approved' AND e.outcome IN ('approve','export')`;
  const args = composeArgs("managed", "exec", "-T", "-e", "PGOPTIONS=-c default_transaction_read_only=on",
    "database", "psql", "-XAtw", "-U", "reports", "-d", "reports", "-v", "ON_ERROR_STOP=1", "-c", sql);
  assert.equal(run("docker", args, true).trim(), "t", "Missing or inconsistent release audit history");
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
  managed("down");
  managed("up", "--no-build", "--wait", "--wait-timeout", "120", "-d");
  assert.equal(Boolean((await session()).setupRequired), false);
  const owner = await login("admin", permanent);
  assert.equal((await session(owner)).role, "Administrator");
  const reader = await login(author.username, author.permanent);
  const republisher = await login(peer.username, peer.permanent);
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
  verifyReleaseAudit();
  const reopened = await change(reader, record, "reopen");
  assert.equal(reopened.stage, "draft");
  await change(republisher, reopened, "export", {}, 403);
  await change(republisher, record, "export", {}, 409);
  console.log("Passed revision, private record, public export and audit persistence, and reopened report restrictions.");
}

let built = false;
try {
  put("override.json", JSON.stringify({ services: { reports: { image } } }));
  docker("build", "--no-cache", "-f", "reporting/Dockerfile", "-t", image, ".");
  built = true;
  try {
    compose("preview", "up", "--no-build", "-d", "--wait", "--wait-timeout", "90");
    run(process.execPath, ["reporting/verify-help.mjs"]);
  } finally {
    compose("preview", "down");
  }
  put("database_password", password());
  put("postgres_admin", password());
  put("accounts.json", JSON.stringify({ workspace: id, origin, bootstrap_verifier_file: "/run/secrets/bootstrap_verifier",
    review_retention_days: 90, audit_retention_days: 365 }));
  const user = process.getuid ? [ "--user", process.getuid() + ":" + process.getgid() ] : ["--user", "0:0"];
  const code = run("docker", ["run", "--rm", "--network", "none", "--read-only", "--log-driver", "none",
    ...user, "--mount", "type=bind,source=" + dir + ",target=/setup", image,
    "-setup-admin", "/setup/bootstrap_verifier", "-workspace", id], true).trim();
  assert.ok(code.length > 15, "Missing setup code");
  chmodSync(join(dir, "bootstrap_verifier"), 0o644);
  try {
    managed("up", "--no-build", "--wait", "--wait-timeout", "120", "-d");
    await verifyManaged(code);
  } finally {
    managed("down", "--volumes");
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
  if (built) docker("image", "rm", image);
}
