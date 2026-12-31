// Exercise the PostgreSQL 16 Debian-to-Alpine transition on synthetic data.
// No existing credentials, projects, databases, networks or data volumes are used.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
// The exact legacy image recorded in the 76752996 release audit, only for this isolated fixture.
const legacy = "postgres:16@sha256:8c56a5f8982cf54400049fdfa1887ac6c3894f9a3c2e1c96646a69a7b9751084";
const dir = mkdtempSync(join(tmpdir(), "artex-pg16-"));
const containers = [];
const project = "artexpgqa" + randomBytes(8).toString("hex");
const target = "artex-reporting-db:" + project;
let built = false;
const common = ["-U", "reports", "-d", "reports", "-w"];

function docker(args, input) {
  const result = spawnSync("docker", args, {
    cwd: root, env: { ...process.env, REPORTING_SECRETS_DIR: dir,
      ARTEX_QA_DATABASE_IMAGE: target, ARTEX_REPORT_PORT: "0", ARTEX_QA_REPORT_IMAGE: "artex-reporting-qa:" + project },
    input, timeout: 180000, maxBuffer: 8 * 1024 * 1024,
  });
  // Do not echo credentials, the dump, SQL statements or fixture rows in CI.
  if (result.status !== 0) throw Error("Disposable database command failed: " + args[0] +
    (args[0] === "exec" ? " " + args[3] : "") + " (status " + (result.status ?? "timeout") + ")");
  return result.stdout;
}

function sql(id, statements) {
  return docker(["exec", "-i", id, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", ...common], statements).toString().trim();
}

function ready(id) {
  // The entrypoint temporarily starts a local Unix socket before init.sql has run.
  docker(["exec", "-i", id, "sh", "-ec",
    "for i in $(seq 1 90); do pg_isready -q -h 127.0.0.1 -U reports -d reports && exit 0; sleep 1; done; exit 1"]);
}

function buildDatabase() {
  const compose = ["compose", "-p", project, "-f", "testing/fixtures/reporting/managed.yml"];
  const config = JSON.parse(docker([...compose, "config", "--format", "json"]));
  const db = config.services.database;
  assert.equal(db.image, target);
  const file = resolve(db.build.context, db.build.dockerfile || "Dockerfile");
  assert.equal(file, join(root, "reporting/postgres/Dockerfile"));
  const from = readFileSync(file, "utf8").split(/\r?\n/).filter(line => /^FROM\s/i.test(line));
  assert.equal(from.length, 2);
  assert.equal(from[1], "FROM patched AS reporting");
  assert.match(from[0], /^FROM postgres:16(?:\.\d+)?-alpine[\d.]*@sha256:[a-f0-9]{64} AS patched$/);
  const data = db.volumes.find(v => v.target === "/var/lib/postgresql/data");
  assert.ok(data?.type === "volume" && data.source === "reporting_data", "Startup must detect the original volume");
  assert.equal(db.environment.POSTGRES_DB, "reports");
  assert.equal(db.environment.POSTGRES_USER, "postgres");
  assert.equal(db.environment.POSTGRES_PASSWORD_FILE, "/run/secrets/postgres_admin");
  docker([...compose, "build", "database"]);
  built = true;
}

function start(image, label, expectedOS) {
  const id = docker(["create", "--network", "none", "--security-opt", "no-new-privileges",
    "--mount", "type=volume,target=/var/lib/postgresql/data",
    ...["postgres_admin", "database_password"].flatMap(key =>
      ["--mount", "type=bind,source=" + join(dir, key) + ",target=/run/secrets/" + key + ",readonly"]),
    "--mount", "type=bind,source=" + join(root, "reporting/init.sql") +
      ",target=/docker-entrypoint-initdb.d/01-reports.sql,readonly",
    "-e", "POSTGRES_DB=reports", "-e", "POSTGRES_USER=postgres",
    "-e", "POSTGRES_PASSWORD_FILE=/run/secrets/postgres_admin", image]).toString().trim();
  assert.match(id, /^[0-9a-f]{64}$/);
  containers.push(id);
  docker(["start", id]);
  ready(id);
  const os = docker(["exec", "-i", id, "cat", "/etc/os-release"]).toString().match(/^ID="?([a-z]+)"?$/m)?.[1];
  assert.equal(os, expectedOS, "Unexpected PostgreSQL distribution");
  const details = JSON.parse(sql(id, `SELECT json_build_object(
    'major', current_setting('server_version_num')::int / 10000,
    'encoding', pg_encoding_to_char(encoding), 'collate', datcollate, 'ctype', datctype,
    'locale_ok', datcollversion IS NOT DISTINCT FROM pg_database_collation_actual_version(oid),
    'restricted', (SELECT NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication)
                  FROM pg_roles WHERE rolname=current_user))
    FROM pg_database WHERE datname=current_database()`));
  assert.equal(details.major, 16);
  assert.equal(details.encoding, "UTF8");
  assert.ok(details.locale_ok && details.restricted && details.collate && details.ctype);
  console.log(label, os, details.encoding, "collation", details.collate, "ctype", details.ctype);
  assert.equal(sql(id, "SELECT count(*) FROM pg_tables WHERE schemaname='public'"), "0");
  return id;
}

function seed(id) {
  let schema = "BEGIN;\nCREATE TABLE reporting_schema (filename text PRIMARY KEY, checksum text NOT NULL);\n";
  for (const name of ["assurance_governance.sql", "engagement_reports.sql", "assurance_accounts.sql", "engagement_approvals.sql"]) {
    const body = readFileSync(join(root, "db/migrations", name), "utf8").replaceAll("\r\n", "\n");
    schema += body + "\nINSERT INTO reporting_schema VALUES ('" + name + "','" +
      createHash("sha256").update(body).digest("hex") + "');\n";
  }
  // Inert binary markers test bytea fidelity. They are not usable account credentials.
  sql(id, schema + `
    INSERT INTO assurance_workspace(workspace,tenant,client,audience) VALUES('qa','local','password','v1');
    INSERT INTO assurance_accounts(workspace,id,username,role,salt,verifier,enabled)
      VALUES('qa', repeat('a',64), 'reviewer', 'Reviewer', decode(repeat('80',16),'hex'),
             decode(repeat('ff00',16),'hex'), false);
    INSERT INTO assurance_sessions VALUES('old-session','qa',repeat('a',64),'Reviewer','qa',now()+interval '1 hour');
    INSERT INTO assurance_engagements(workspace,revision,stage,editor,contributors,payload)
      VALUES('qa',3,'approved',repeat('a',64),ARRAY[repeat('a',64)],'{"name":"Zürich 東京 دبي","private":"fixture"}');
    INSERT INTO assurance_approvals(workspace,engagement_id,revision,recorded_at,reviewer,publisher,report,sha256)
      SELECT workspace,id,revision,recorded_at,editor,'publisher',body,encode(sha256(convert_to(body,'UTF8')),'hex')
      FROM assurance_engagements, (VALUES ('{"name":"Zürich 東京 دبي","revision":3}')) AS fixture(body);
    INSERT INTO assurance_events(workspace,actor,role,action,outcome)
      VALUES('qa','publisher','Publisher','engagement:1:3','approve');
    INSERT INTO assurance_decisions(workspace,finding_id,revision,actor,outcome,reason)
      VALUES('qa',42,'3','publisher','approved','reviewed');
    COMMIT;`);
}

function snapshot(id) {
  // Ordering by UTF-8 bytes is deterministic across libc implementations.
  const rows = sql(id, `SELECT jsonb_build_array(
    (SELECT jsonb_agg(t ORDER BY filename COLLATE "C") FROM reporting_schema t),
    (SELECT to_jsonb(t) FROM assurance_workspace t),
    (SELECT to_jsonb(t) FROM assurance_accounts t),
    (SELECT to_jsonb(t) FROM assurance_engagements t),
    (SELECT to_jsonb(t) FROM assurance_approvals t),
    (SELECT to_jsonb(t) FROM assurance_events t),
    (SELECT to_jsonb(t) FROM assurance_decisions t)
  )`);
  assert.ok(rows.includes("Zürich 東京 دبي"));
  return createHash("sha256").update(rows).digest("hex");
}

function verifyLegacyGuard(source) {
  // Use only the stopped synthetic source volume. A writable mount proves the
  // guard itself prevents chown, rather than a read-only mount masking it.
  docker(["stop", source]);
  const mounts = JSON.parse(docker(["inspect", "--format", "{{json .Mounts}}", source]));
  const data = mounts.find(m => m.Destination === "/var/lib/postgresql/data");
  assert.equal(data.Type, "volume");
  assert.match(data.Name, /^[0-9a-f]{64}$/);
  const mount = "type=volume,source=" + data.Name + ",target=/var/lib/postgresql/data";
  const ownership = () => docker(["run", "--rm", "--read-only", "--network", "none",
    "--mount", mount + ",readonly", "--entrypoint", "sh", target, "-ec",
    'cd "$PGDATA"; test "$(cat PG_VERSION)" = 16; test ! -e .artex-alpine16; stat -c "%u:%g:%a" . PG_VERSION base']);
  const before = ownership();
  const check = docker(["create", "--network", "none", "--mount", mount, target]).toString().trim();
  assert.match(check, /^[0-9a-f]{64}$/);
  containers.push(check);
  docker(["start", check]);
  assert.equal(docker(["wait", check]).toString().trim(), "1", "Legacy startup must refuse the volume");
  const log = spawnSync("docker", ["logs", check], { timeout: 10000, encoding: "utf8" });
  assert.ok(log.status === 0 && log.stderr.includes("Existing database needs a logical restore"),
    "Expected an explicit migration warning from the database entrypoint");
  assert.ok(ownership().equals(before), "The new image changed legacy database ownership or permissions");
  console.log("Passed refusal of a legacy data volume before ownership changes.");
}

try {
  for (const key of ["database_password", "postgres_admin"]) {
    writeFileSync(join(dir, key), randomBytes(32).toString("hex"));
    chmodSync(join(dir, key), 0o644);
  }
  buildDatabase();
  const source = start(legacy, "Source", "debian");
  seed(source);
  assert.equal(sql(source, "SELECT count(*) FROM assurance_sessions"), "1");
  const before = snapshot(source);
  const dest = start(target, "Destination", "alpine");
  const dump = docker(["exec", "-i", source, "pg_dump", ...common, "-Fc", "--no-owner",
    "--no-privileges", "--exclude-table-data=public.assurance_sessions"]);
  try {
    assert.ok(dump.subarray(0, 5).toString() === "PGDMP");
    docker(["exec", "-i", dest, "pg_restore", ...common, "--no-owner", "--no-privileges",
      "--single-transaction", "--exit-on-error"], dump);
  } finally {
    dump.fill(0);
  }
  assert.equal(snapshot(dest), before, "Restored database state differs from source");
  docker(["restart", dest]);
  ready(dest);
  assert.equal(snapshot(dest), before, "Restart changed restored records");
  assert.equal(sql(dest, "SELECT count(*) FROM assurance_sessions"), "0");
  assert.equal(sql(dest, `INSERT INTO assurance_events(workspace,actor,role,action,outcome)
    VALUES('qa','publisher','Publisher','engagement:1:3','export') RETURNING id`), "2");
  assert.equal(snapshot(source), before, "Restored write affected the source");
  assert.equal(sql(source, "SELECT count(*) FROM assurance_sessions"), "1");
  verifyLegacyGuard(source);
  console.log("Passed isolated cross-image restore, UTF-8 records, account and audit integrity, session exclusion and restart.");
} finally {
  try {
    // Release the guard container before its source's anonymous volume.
    for (const id of containers.reverse()) docker(["rm", "--force", "--volumes", id]);
  } finally {
    rmSync(dir, {recursive: true, force: true});
    if (built) docker(["image", "rm", target]);
  }
}
