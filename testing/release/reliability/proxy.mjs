// Disposable TLS terminator for the reporting installation tests. The only
// possible upstream is the loopback port reserved by test-install.mjs.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

const loopback = "127.0.0.1";

function certificate() {
  const directory = mkdtempSync(join(tmpdir(), "artex-test-tls-"));
  try {
    const openssl = process.platform === "win32"
      ? join(process.env.ProgramFiles, "Git", "usr", "bin", "openssl.exe") : "openssl";
    execFileSync(openssl, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
      "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1,DNS:localhost",
      "-keyout", "key.pem", "-out", "cert.pem"], { cwd: directory, stdio: "ignore" });
    return {
      key: readFileSync(join(directory, "key.pem")),
      cert: readFileSync(join(directory, "cert.pem")),
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export async function withProxy(port, callback) {
  const { cert, key } = certificate();
  let origin;
  const server = createServer({ key, cert, minVersion: "TLSv1.2" }, (req, res) => {
    if ("https://" + req.headers.host !== origin || !req.url.startsWith("/") || req.url.startsWith("//")) {
      res.writeHead(421).end();
      return;
    }
    // Map only our disposable browser origin to the configured application
    // origin. Leave missing origins missing and reject unrelated origins.
    const headers = { host: "review.example", "x-forwarded-proto": "https" };
    for (const key of ["accept", "content-type", "cookie"]) {
      if (req.headers[key] !== undefined) headers[key] = req.headers[key];
    }
    if (req.headers.origin !== undefined) {
      headers.origin = req.headers.origin === origin ? "https://review.example" : "https://unauthorized.invalid";
    }
    const upstream = request({
      host: loopback, port, method: req.method, path: req.url, headers,
      signal: AbortSignal.timeout(15000),
    }, reply => {
      reply.on("error", () => res.destroy());
      const { connection, "keep-alive": keepAlive, "transfer-encoding": encoding, ...headers } = reply.headers;
      res.writeHead(reply.statusCode, headers);
      reply.pipe(res);
    });
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502).end();
      else res.destroy();
    });
    req.on("error", () => upstream.destroy());
    req.pipe(upstream);
  });
  server.listen(0, loopback);
  await once(server, "listening");
  origin = "https://" + loopback + ":" + server.address().port;
  try {
    return await callback(origin, cert);
  } finally {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }
}
