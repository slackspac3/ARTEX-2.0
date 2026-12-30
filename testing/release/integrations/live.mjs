// Only explicit protected runs may send these synthetic requests. Never print
// URLs, keys, request/response bodies, model-generated text or raw errors.
import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { evaluateAI, verifyDelivery } from "./probes.mjs";

const blocked = new BlockList();
for (const [prefix, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
]) blocked.addSubnet(prefix, bits);

function publicLookup(host, _, done) {
  // Check the actual address supplied to the socket, without a second lookup.
  lookup(host, { family: 4 }, (err, address) => {
    if (err || blocked.check(address)) return done(Error("Disallowed receiver"));
    done(null, address, 4);
  });
}

export async function send(url, key, body) {
  const endpoint = new URL(url);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password ||
      endpoint.port || endpoint.search || endpoint.hash || !endpoint.hostname.includes(".") ||
      isIP(endpoint.hostname) || endpoint.hostname.startsWith("[") || !/^[!-~]+$/.test(key)) {
    throw Error("Invalid HTTPS endpoint or credential");
  }
  const data = JSON.stringify(body);
  if (Buffer.byteLength(data) > 4096) throw Error("Payload limit exceeded");
  const response = await new Promise((resolve, reject) => {
    const req = request(endpoint, {
      method: "POST", family: 4, lookup: publicLookup, agent: false,
      rejectUnauthorized: true, signal: AbortSignal.timeout(30000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    }, resolve);
    req.on("error", reject);
    req.end(data);
  });
  if (response.statusCode < 200 || response.statusCode >= 300 ||
      !/^application\/json(?:;|$)/i.test(response.headers["content-type"] || "")) {
    response.destroy();
    throw Error("Receiver did not accept JSON");
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of response) {
    size += chunk.length;
    if (size > 65536) throw Error("Response limit exceeded");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function run(mode, env, transport = send) {
  if (!["ai", "delivery"].includes(mode)) return 1;
  const prefix = "ARTEX_TEST_" + mode.toUpperCase();
  const url = env[prefix + "_URL"];
  const key = env[prefix + "_KEY"];
  const model = env.ARTEX_TEST_AI_MODEL;
  if (env.ARTEX_LIVE_TESTS !== "1" || !url || !key || (mode === "ai" && !model)) return 78;
  if (env.GITHUB_ACTIONS === "true" && (!["workflow_dispatch", "schedule"].includes(env.GITHUB_EVENT_NAME) ||
      env.GITHUB_REF !== "refs/heads/main")) return 78;
  try {
    const post = (body) => transport(url, key, body);
    if (mode === "ai") {
      if (!/^[A-Za-z0-9._:/-]{1,128}$/.test(model)) return 1;
      await evaluateAI(post, model);
    } else {
      await verifyDelivery(post);
    }
    return 0;
  } catch {
    return 1;
  }
}

if (import.meta.main) {
  const start = Date.now();
  process.exitCode = await run(process.argv[2], process.env);
  if (process.exitCode === 78) console.log("Blocked. Live checks need an approved run and test configuration.");
  else if (process.exitCode) console.error("Live check failed. Check configuration, transport and response contract.");
  else console.log("Verified synthetic " + (process.argv[2] === "ai" ? "AI attribution" : "delivery receipt") +
                   " in " + (Date.now() - start) + " ms.");
}
