// Executed only by reporting/test-install.mjs on its own managed installation.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { Agent, request } from "node:https";
import { isDeepStrictEqual } from "node:util";
import { measure, settings } from "./load.mjs";
import { withProxy } from "./proxy.mjs";

const credentials = () => randomBytes(24).toString("hex");

function client(origin, agent) {
  return async (path, status, { body, cookie, headers = {} } = {}) => {
    const res = await new Promise((resolve, reject) => {
      const req = request(origin + "/api/assurance/" + path, {
        // Verify the proxy's TLS name independently of the HTTP Host test.
        servername: "localhost", agent, method: body ? "POST" : "GET", signal: AbortSignal.timeout(15000),
        headers: { origin, "content-type": "application/json", ...(cookie && { cookie }), ...headers },
      }, resolve);
      req.on("error", reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
    let text = "";
    res.setEncoding("utf8");
    for await (const chunk of res) text += chunk;
    assert.equal(res.statusCode, status, path + " returned HTTP " + res.statusCode);
    if (status !== 421) {
      assert.equal(res.headers["cache-control"], "no-store");
      assert.equal(res.headers["referrer-policy"], "no-referrer");
      assert.equal(res.headers["x-content-type-options"], "nosniff");
      assert.ok(res.headers["content-security-policy"]?.includes("frame-ancestors 'none'"));
    }
    const data = status === 200 ? JSON.parse(text) : undefined;
    return { data, cookie: res.headers["set-cookie"]?.[0] };
  };
}

async function signIn(api, username, password) {
  const { cookie } = await api("login", 204, { body: { username, password, newPassword: credentials() } });
  const fields = cookie?.split("; ");
  assert.ok(fields?.[0].match(/^__Host-art-assurance=.+$/) &&
    ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"].every(flag => fields.includes(flag)) &&
    !fields.some(field => /^domain=/i.test(field)), "Session cookie protections missing");
  return fields[0];
}

async function verifyProxy(api, origin, port, cert, admin) {
  // Fail if the client would trust an unknown chain or the wrong hostname.
  for (const [ca, servername, code] of [
    [[], "localhost", "DEPTH_ZERO_SELF_SIGNED_CERT"],
    [cert, "mismatch.invalid", "ERR_TLS_CERT_ALTNAME_INVALID"],
  ]) {
    await assert.rejects(new Promise((resolve, reject) => {
      request(origin + "/", { agent: false, ca, servername, rejectUnauthorized: true,
        signal: AbortSignal.timeout(5000) }, res => {
        res.resume();
        resolve();
      }).on("error", reject).end();
    }), { code });
  }
  // The actual application must also reject a direct HTTP request without
  // the trusted HTTPS indicator, even when Host and Origin otherwise match.
  const status = await new Promise((resolve, reject) => {
    httpRequest({ host: "127.0.0.1", port, path: "/api/assurance/access", agent: false,
      headers: { host: "review.example", origin: "https://review.example" },
      signal: AbortSignal.timeout(5000) }, res => {
      res.resume();
      resolve(res.statusCode);
    }).on("error", reject).end();
  });
  assert.equal(status, 403);
  await api("access", 421, { headers: { host: "unexpected.invalid" } });
  await api("accounts", 401);
  // Incoming forwarding hints are discarded. Only the TLS terminator's own
  // host and scheme determine the upstream request.
  const { data } = await api("access", 200, { cookie: admin,
    headers: { "x-forwarded-proto": "http", "x-forwarded-host": "unexpected.invalid" } });
  assert.equal(data.role, "Administrator");
  assert.equal(data.authenticated, true);
  await api("logout", 403, { cookie: admin, body: {}, headers: { origin: "https://other.invalid" } });
  await api("accounts", 200, { cookie: admin });
  const logout = await api("logout", 204, { cookie: admin, body: {} });
  assert.ok(logout.cookie?.includes("Max-Age=0"), "Missing session deletion");
  await api("accounts", 401, { cookie: admin });
  console.log("Passed TLS trust and hostname validation, forwarding, origin rejection, protected cookies and logout.");
}

async function verifyLoad(api, admin, budget) {
  const fixture = new URL("../../../internal/assurance/testdata/harbor.json", import.meta.url);
  const { data } = JSON.parse(readFileSync(fixture, "utf8"));
  const reviewers = [];
  const expectedList = [];
  for (let i = 0; i < budget.clients; i++) {
    const username = "load-reader-" + i;
    const password = credentials();
    await api("accounts", 204, { cookie: admin,
      body: { action: "create", role: "Reviewer", username, password } });
    const cookie = await signIn(api, username, password);
    const scope = "Synthetic reporting check " + i;
    const { data: saved } = await api("engagements", 200, { cookie,
      body: { action: "save", id: "0", revision: 0, data: { ...data, scope } } });
    const { id, name, stage, revision, updated } = saved;
    assert.equal(saved.data.scope, scope);
    assert.equal(saved.isEditor, true);
    assert.equal(stage, "draft");
    assert.equal(revision, 1);
    expectedList.unshift({ id, name, stage, revision, updated });
    reviewers.push({ cookie, saved });
  }
  const readers = reviewers.map(({ cookie, saved }) => [
    { read: async () => (await api("engagements", 200, { cookie })).data, expected: expectedList },
    { read: async () => (await api("engagements/" + saved.id, 200, { cookie })).data, expected: saved },
  ]);
  const validate = async () => {
    for (const routes of readers) {
      for (const { read, expected } of routes) {
        assert.ok(isDeepStrictEqual(await read(), expected), "Record or list differs from the saved fixture");
      }
    }
  };
  await validate();
  const stats = await measure(readers, budget);
  console.log(JSON.stringify({ load: stats }));
  if (process.env.GITHUB_OUTPUT) {
    for (const field of ["clients", "seconds", "requests", "errors", "p95_us", "max_us"]) {
      if (Number.isSafeInteger(stats[field])) {
        appendFileSync(process.env.GITHUB_OUTPUT, "load_" + field + "=" + stats[field] + "\n");
      }
    }
  }
  assert.ok(stats.passed, "Sustained reporting workload did not meet the request, integrity or latency budgets");
  await validate();
  console.log("Passed sustained authenticated HTTPS reads and post-load data checks.");
}

export async function verify({ check, port, code }) {
  assert.ok(["--tls", "--load"].includes(check));
  const budget = check === "--load" ? settings(process.env) : null;
  await withProxy(port, async (origin, cert) => {
    const agent = new Agent({ ca: cert, rejectUnauthorized: true, keepAlive: true, minVersion: "TLSv1.2" });
    try {
      const api = client(origin, agent);
      assert.equal((await api("access", 200)).data.setupRequired, true);
      const admin = await signIn(api, "admin", code);
      if (budget) await verifyLoad(api, admin, budget);
      else await verifyProxy(api, origin, port, cert, admin);
    } finally {
      agent.destroy();
    }
  });
}
