import {
  checks,
  coverage,
  duration,
  empty,
  example,
  gaps,
  infrastructureExample,
  project,
  oversight,
  recoveryDeadline,
  reportProblem,
  revisitClosures,
  sameAccount,
  sorted,
  upgrade,
  warningWindow,
  withoutEvent,
} from "./model.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("draft recovery needs the same live managed account and signed-in role", () => {
  const now = Date.parse("2026-01-02T03:04:00Z");
  const owner = {
    accountId: "account-one", workspace: "work", username: "one", authenticated: true,
    managed: true, role: "Reviewer", expires: new Date(now - 1).toISOString()
  };
  const resumed = {...owner, expires: new Date(now + 1_800_000).toISOString()};
  assert.equal(sameAccount(owner, resumed, now), true);
  for (const changed of [
    {accountId: "other"}, {workspace: "elsewhere"}, {role: "Publisher"}, {username: "two"},
    {managed: false}, {authenticated: false}, {expires: "bad"}, {expires: new Date(now).toISOString()}
  ]) {
    assert.equal(sameAccount(owner, {...resumed, ...changed}, now), false);
  }
  assert.equal(sameAccount({...owner, accountId: ""}, {...resumed, accountId: ""}, now), false);
});

test("draft warning and recovery windows are bounded even if a tab sleeps or loses access early", () => {
  assert.equal(warningWindow, 300_000);
  const expiry = 10_000_000;
  assert.equal(recoveryDeadline(expiry, expiry), expiry + 300_000);
  assert.equal(recoveryDeadline(expiry, expiry - 5000), expiry + 295_000);
  assert.equal(recoveryDeadline(expiry, expiry + 600_000), expiry + 300_000);
});

test("report errors expose approved validation messages only", () => {
  const error = (validation) => Object.assign(new Error(), {validation});
  const message = "Check findings[0].title for unsupported formatting.";
  assert.equal(reportProblem(error({error: "invalid_report_text", message})), message);
  assert.equal(reportProblem(error({error: "invalid_report", message})), message);
  for (const validation of [null, 0, "private", {error: "internal", message: "private"},
    {error: "invalid_report", message: ["private"]}, {error: "invalid_report_text", message: "private".repeat(100)}])
    assert.doesNotMatch(reportProblem(error(validation)), /private/);
  const d = empty();
  d.name = "گزارش می‌نویسم 👩‍💻";
  assert.deepEqual(gaps(d, false), []);
});

test("account oversight distinguishes overlap, missing evidence and retained records", () => {
  assert.match(oversight(true), /managed both accounts/);
  assert.match(oversight(null), /incomplete/);
  assert.match(oversight(undefined), /incomplete/);
  assert.match(oversight(false), /cannot establish independent review/);
});

test("a blank record can be drafted but cannot be submitted", () => {
  const d = empty();
  assert.ok(gaps(d, false).length);
  d.name = "Tabletop";
  assert.deepEqual(gaps(d, false), []);
  assert.ok(gaps(d, true).length);
});
test("elapsed time is measured from alert creation across UTC midnight", () => {
  const d = example();
  d.events = d.events.map((e) => ({ ...e, time: "2025" + e.time.slice(4) }));
  assert.deepEqual(gaps(d, true), []);
  assert.equal(duration(d, "ack").minutes, 6);
  assert.equal(duration(d, "notice").status, "Late");
  assert.equal(duration(d, "notice").minutes, 19);
  assert.equal(duration(d, "closure").status, "Unverified");
  d.events[2].time = "2025-10-14T23:58";
  d.events[3].time = "2025-10-15T00:08";
  assert.equal(duration(d, "ack").minutes, 10);
  assert.equal(duration(d, "ack").status, "Within Target");
  assert.equal(duration(d, "notice").minutes, null);
  assert.ok(gaps(d, true).some((s) => s.includes("precedes")));
});
test("chronological order is independent of record identity and source order", () => {
  const d = example();
  d.events.reverse();
  assert.equal(sorted(d.events)[0].id, 1);
  assert.equal(d.events[0].id, 6);
  const edited = withoutEvent(d, 2);
  assert.deepEqual(d.findings[0].evidence, [1, 2]);
  assert.deepEqual(edited.findings[0].evidence, [1]);
  assert.ok(gaps(withoutEvent(edited, 1), true).some((s) => s.includes("Link evidence")));
});
test("missing or ambiguous response records cannot silently imply a miss", () => {
  const d = example();
  assert.equal(duration(withoutEvent(d, 5), "notice").status, "Unverified");
  assert.equal(duration(withoutEvent(d, 3), "ack").status, "Unverified");
  d.events.push({ ...d.events[2], id: 77 });
  assert.ok(gaps(d, false).some((s) => s.includes("Keep one")));
});
test("AI provenance and human explanation must accompany each supplied draft", () => {
  const d = example();
  d.findings[0].explanation = " ";
  assert.ok(gaps(d, true).some((s) => s.includes("explanation")));
  d.findings[0].draft = "";
  d.findings[0].attribution = "";
  assert.ok(!gaps(d, true).some((s) => s.includes("explanation")));
});

test("the UI and API use the same approved fields and private omissions", () => {
  const fixture = JSON.parse(
    readFileSync(new URL("../../../../../internal/assurance/testdata/harbor.json", import.meta.url), "utf8"),
  );
  const d = infrastructureExample();
  assert.deepEqual(gaps(d, true), []);
  assert.deepEqual(d, fixture.data);
  const report = project(d);
  assert.deepEqual(report, fixture.release);
  assert.ok(!report.events.some((e) => e.id === 8));
  for (const label of [
    "authority",
    "custodian",
    "note",
    "corroboration",
    "contrary",
    "attribution",
    "draft",
    "explanation",
    "disposition",
    "publish",
  ])
    assert.ok(!JSON.stringify(report).includes('"' + label + '":'), label);
});

test("overlapping clocks stay independent and account for uncertainty at both ends", () => {
  const d = infrastructureExample();
  assert.equal(duration(d, "ack").minutes, null);
  assert.equal(duration(d, "ack", 1).minutes, 8);
  assert.equal(duration(d, "ack", 2).status, "Unverified");
  assert.equal(duration(d, "ack", 2).lower, 8);
  assert.equal(duration(d, "ack", 2).upper, 16);
  assert.equal(duration(project(d), "ack", 2).minutes, null);
  d.events.forEach((e) => {
    e.uncertainty = 0;
  });
  assert.equal(duration(d, "ack", 2).status, "Late");
  d.responses[1].acknowledge = 12;
  assert.equal(duration(d, "ack", 2).status, "Within Target");
  d.events.push({ ...d.events[7], id: 30 });
  assert.equal(duration(d, "ack", 2).status, "Unverified");
  assert.ok(gaps(d, false).some((t) => t.includes("Keep one")));
  assert.equal(duration(d, "ack", 1).status, "Within Target");
});
test("service counts ignore duplicate layer membership and separate exclusions", () => {
  const d = infrastructureExample();
  assert.deepEqual(coverage(d), { total: 2, conclusive: 1, gaps: 0, excluded: 1 });
  assert.equal(new Set(d.objectives.flatMap((o) => o.layers)).size, 7);
  d.objectives[0].layers.push(7);
  assert.ok(gaps(d, false).length);
  d.objectives[0].layers = [0];
  assert.ok(gaps(d, false).length);
});
test("OT safety and continuity require observed evidence and owner confirmation", () => {
  const d = infrastructureExample();
  d.operations.safety = "affected";
  assert.ok(gaps(d, true).length);
  d.operations.confirmation = "Signed by owner";
  assert.ok(gaps(d, true).length);
  d.objectives[1].basis = "observed";
  assert.deepEqual(gaps(d, true), []);
});
test("each skill supplies a reason and only references existing observations across all seven layers", () => {
  const d = infrastructureExample();
  const f = d.findings[0];
  for (let layer = 1; layer <= 7; layer++) {
    d.objectives[1].layers = [layer];
    const result = checks(d, f);
    assert.equal(new Set(result.map((s) => s.skill)).size, 6);
    assert.ok(result[0].reason.includes("L" + layer));
    assert.ok(result.every((s) => s.reason.length > 0 && s.ids.every((id) => d.events.some((e) => e.id === id))));
    assert.equal(result.find((s) => s.skill === "Evidence Reviewer").state, "check");
  }
  f.disposition = "pending";
  assert.ok(gaps(d, true).length);
  f.disposition = "revised";
  f.contrary = [3];
  assert.ok(gaps(d, false).length);
});
test("retest closure needs new, public, comparable evidence and is withdrawn when it disappears", () => {
  const d = infrastructureExample();
  const r = d.findings[0].followup;
  r.status = "closed";
  assert.ok(gaps(d, true).length);
  r.scope = "same";
  assert.ok(gaps(d, true).length);
  r.evidence = [4];
  assert.deepEqual(gaps(d, true), []);
  d.events[3].publish = false;
  assert.equal(revisitClosures(d).findings[0].followup.status, "pending");
  assert.equal(project(d).findings[0].followup.status, "pending");
  assert.deepEqual(withoutEvent(d, 4).findings[0].followup.evidence, []);
  assert.deepEqual(withoutEvent(d, 8).findings[0].contrary, []);
  assert.deepEqual(withoutEvent(d, 3).objectives[1].evidence, [7]);
});
test("language cues and possible identifiers show a review reason without altering the finding", () => {
  const d = infrastructureExample();
  const f = d.findings[0];
  f.owner = "review@example.invalid";
  const before = JSON.stringify(d);
  const r = checks(d, f);
  assert.match(r.find((x) => x.skill === "Scope Reviewer").reason, /plant was offline/);
  assert.match(r.find((x) => x.skill === "Publication Reviewer").reason, /email address/);
  assert.equal(JSON.stringify(d), before);
});
test("single-timeline legacy records are readable and upgrade only on explicit selection", () => {
  const d = example();
  delete d.version;
  delete d.responses;
  delete d.objectives;
  delete d.findings[0].disposition;
  delete d.findings[0].objectiveId;
  for (const e of d.events) {
    delete e.publish;
    delete e.response;
  }
  assert.equal(duration(d, "ack").minutes, 6);
  assert.equal(project(d).events.length, 6);
  assert.deepEqual(gaps(d, true), []);
  const next = upgrade(d);
  assert.equal(next.version, 2);
  assert.equal(duration(next, "ack", 1).minutes, 6);
  assert.equal(project(next).events.length, 0);
  assert.equal(d.version, undefined);
  assert.ok(gaps(next, true).length);
});
