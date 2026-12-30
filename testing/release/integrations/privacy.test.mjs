import assert from "node:assert/strict";
import test from "node:test";
import harbor from "../../../internal/assurance/testdata/harbor.json" with { type: "json" };
import { project } from "../../../web/src/app/assurance/engagements/model.ts";
import { aiBody } from "./probes.mjs";

test("Private review fields cannot alter released JSON or the synthetic AI request", () => {
  const record = structuredClone(harbor.data);
  const token = "PRIVATE-SYNTHETIC-µ";
  for (const field of ["authority", "safety", "handover", "assigned"]) record[field] = token;
  record.operations.authority = token;
  for (const f of record.findings) {
    for (const field of ["draft", "attribution", "explanation"]) f[field] = token;
  }
  for (const e of record.events) {
    e.custodian = e.note = e.corroboration = token;
    if (!e.publish) e.source = e.summary = token;
  }
  const original = structuredClone(record);
  assert.deepEqual(project(record), harbor.release);
  const body = aiBody("fixture", record);
  assert.deepEqual(body, aiBody("fixture"));
  assert.ok(!JSON.stringify(body).includes(token));
  assert.deepEqual(record, original);
});

test("Revoking publication removes evidence from every reference and blocks the AI request", () => {
  const record = structuredClone(harbor.data);
  record.events.find(e => e.id === 7).publish = false;
  const release = project(record);
  const visible = new Set(release.events.map(e => e.id));
  assert.ok(!visible.has(7) && !visible.has(8));
  for (const entry of [...release.findings, ...release.objectives, ...release.findings.map(f => f.followup)]) {
    assert.ok(entry.evidence.every(id => visible.has(id)));
  }
  assert.throws(() => aiBody("fixture", record), /fixture/);
});

test("Even public reporting free text stays out of the AI evaluation", () => {
  const record = structuredClone(harbor.data);
  record.events.find(e => e.id === 5).summary = "Public narrative that should not reach a model";
  record.findings[0].statement = "Unreviewed summary";
  assert.deepEqual(aiBody("fixture", record), aiBody("fixture"));
  record.events.find(e => e.id === 9).summary = "Changed scope requires review";
  assert.throws(() => aiBody("fixture", record), /fixture/);
});
