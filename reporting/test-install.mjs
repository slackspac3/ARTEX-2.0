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
const compose = (mode, ...args) => docker("compose", "-p", id + mode, "-f",
  mode === "preview" ? "compose.reporting.yml" : "compose.reporting-managed.yml",
  "-f", override, ...args);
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
async function verifyManaged(code) {
  assert.equal((await session()).setupRequired, true);
  const permanent = password();
  const admin = await login("admin", code, permanent);
  assert.equal((await session(admin)).role, "Administrator");
  await api("login", 401, { username: "admin", password: code });
  await api("engagements", 403, undefined, admin);
  const first = password(), next = password();
  await api("accounts", 204, { action: "create", username: "qa-reviewer", role: "Reviewer", password: first }, admin);
  const reviewer = await login("qa-reviewer", first, next);
  await api("accounts", 403, undefined, reviewer);
  const data = JSON.parse(readFileSync(join(root, "internal/assurance/testdata/harbor.json"), "utf8")).data;
  const saved = JSON.parse((await api("engagements", 200, { action: "save", id: "0", revision: 0, data }, reviewer)).text);
  assert.equal(saved.name, "Harbor Relay");
  await api("logout", 204, {}, reviewer);
  assert.equal((await session(reviewer)).authenticated, false);
  console.log("Passed enrollment, code retirement, account permissions, report save and sign-out.");
  put("bootstrap_verifier", "");
  managed("down");
  managed("up", "--no-build", "--wait", "--wait-timeout", "120", "-d");
  assert.equal(Boolean((await session()).setupRequired), false);
  assert.equal((await session(await login("admin", permanent))).role, "Administrator");
  const reader = await login("qa-reviewer", next);
  const list = JSON.parse((await api("engagements", 200, undefined, reader)).text);
  assert.ok(list.some(row => row.id === saved.id && row.name === saved.name && row.revision === saved.revision),
    "Saved report missing after restart");
  console.log("Passed administrator and reviewer sign-in and exact saved revision after recreation.");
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
