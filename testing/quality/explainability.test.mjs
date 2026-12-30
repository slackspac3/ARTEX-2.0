// Run the shipped review rules against the same fictional case as the API.
// A draft is input data here. No model, provider credentials or network are used.
import assert from "node:assert/strict";
import test from "node:test";
import harbor from "../../internal/assurance/testdata/harbor.json" with { type: "json" };
import { checks, gaps, project, withoutEvent } from "../../web/src/app/assurance/engagements/model.ts";

function review(record, skill, state, citations, reason) {
  const before = structuredClone(record);
  const output = checks(record, record.findings[0]);
  assert.deepEqual(record, before, "Review changed its own source evidence or human decision");
  assert.equal(output.length, 6);
  assert.equal(new Set(output.map((row) => row.skill)).size, 6);
  const result = output.find((row) => row.skill === skill);
  assert.ok(result, skill);
  assert.equal(result.state, state, skill);
  assert.match(result.reason, reason, skill);
  assert.deepEqual(result.ids.toSorted(), citations.toSorted(), skill);
  for (const id of result.ids) {
    assert.equal(record.events.filter((event) => event.id === id).length, 1, "Citation must resolve exactly once");
  }
}

test("Scope Reviewer flags an unsupported outage and explains the limits of a simulated observation", () => {
  const record = structuredClone(harbor.data);
  review(record, "Scope Reviewer", "check", [3, 7], /Simulated.*L1 Physical.*L2 Data Link.*plant was offline/);
  record.findings[0].objectiveId = undefined;
  review(record, "Scope Reviewer", "unknown", [], /Link an objective/);
  assert.match(gaps(record, true).join(" "), /Choose a service objective/);
});

test("Clock Reviewer keeps a disputed acknowledgment uncertain until its evidence changes", () => {
  const record = structuredClone(harbor.data);
  const uncertain = /8 to 16 min against 10 min \(Unverified\)/;
  review(record, "Clock Reviewer", "check", [3, 7, 8], uncertain);
  // Reordering evidence must not change the attribution of the timing decision.
  record.events.reverse();
  review(record, "Clock Reviewer", "check", [3, 7, 8], uncertain);
  review(withoutEvent(record, 8), "Clock Reviewer", "check", [3, 7], /missing or ambiguous endpoints/);
  for (const event of record.events) event.uncertainty = 0;
  review(record, "Clock Reviewer", "check", [3, 7, 8], /12 min against 10 min \(Late\)/);
  record.events.find((event) => event.id === 8).time = "2025-11-18T09:13";
  review(record, "Clock Reviewer", "ok", [3, 7, 8], /10 min against 10 min \(Within Target\)/);
});

test("Evidence Reviewer requires human disposition, attribution and an explanation even with valid citations", () => {
  const record = structuredClone(harbor.data);
  review(record, "Evidence Reviewer", "check", [3, 7, 8, 9], /3 supporting and 1 contrary.*conflicting accounts/);
  assert.deepEqual(gaps(record, true), []);
  for (const [field, value] of [["draft", " "], ["attribution", ""], ["explanation", " "], ["disposition", "pending"]]) {
    const incomplete = structuredClone(record);
    incomplete.findings[0][field] = value;
    assert.match(gaps(incomplete, true).join(" "), /draft, attribution, explanation and review decision/, field);
  }
  record.findings[0].contrary = [];
  record.findings[0].disposition = "pending";
  review(record, "Evidence Reviewer", "check", [3, 7, 9], /Complete the AI attribution, explanation and decision/);
  record.findings[0].disposition = "revised";
  review(record, "Evidence Reviewer", "ok", [3, 7, 9], /Compare the draft with the human decision/);
  record.findings[0].contrary = [3];
  assert.match(gaps(record, true).join(" "), /distinct, valid supporting and contrary references/);
});

test("OT Impact Reviewer distinguishes unknown impact from owner-confirmed observations", () => {
  const record = structuredClone(harbor.data);
  const skill = "OT Impact Reviewer";
  review(record, skill, "unknown", [3, 7], /Continuity · Unverified.*Safety · Out of Scope/);
  record.operations.continuity = "affected";
  review(record, skill, "check", [3, 7], /requires observed evidence and an approval reference/);
  record.operations.confirmation = "Fictional Approval 12";
  assert.match(gaps(record, true).join(" "), /observed OT evidence and an owner approval reference/);
  record.objectives.find((objective) => objective.id === 2).basis = "observed";
  review(record, skill, "ok", [3, 7], /Continuity · Impact Confirmed/);
  record.operations.confirmation = "";
  assert.match(gaps(record, true).join(" "), /owner approval reference/);
});

test("Publication Reviewer keeps private citations, internal notes and AI drafts out of client data", () => {
  const record = structuredClone(harbor.data);
  const finding = record.findings[0];
  review(record, "Publication Reviewer", "ok", [3, 7, 9], /3 of 3 supporting records/);
  finding.draft = "Private synthetic prediction";
  finding.explanation = "Private reviewer reasoning";
  finding.attribution = "Internal synthetic provider";
  record.events.find((event) => event.id === 7).note = "Private controller comment";
  record.events.find((event) => event.id === 8).summary = "Restricted counterevidence";
  assert.deepEqual(project(record), harbor.release);
  record.events.find((event) => event.id === 7).publish = false;
  review(record, "Publication Reviewer", "check", [3, 7, 9], /2 of 3 supporting records/);
  const released = project(record);
  assert.deepEqual(released.findings[0].evidence, [3, 9]);
  assert.deepEqual(released.findings[0].followup.evidence, []);
  assert.deepEqual(released.objectives.find((objective) => objective.id === 2).evidence, [3]);
  assert.ok(released.events.every((event) => ![7, 8].includes(event.id)));
});

test("Retest Reviewer requires comparable scope and fresh public evidence before closure", () => {
  const record = structuredClone(harbor.data);
  const retest = record.findings[0].followup;
  retest.status = "closed";
  review(record, "Retest Reviewer", "check", [7], /Narrower scope.*0 new public records/);
  assert.match(gaps(record, true).join(" "), /Verified closure requires comparable scope/);
  retest.scope = "same";
  retest.evidence = [8];
  review(record, "Retest Reviewer", "check", [8], /closure needs new evidence/);
  assert.equal(project(record).findings[0].followup.status, "pending");
  record.events.push({
    ...record.events.find((event) => event.id === 9),
    id: 10, time: "2025-11-19T09:00", source: "Follow-up Log",
    summary: "Both shifts recorded timely acceptance during the follow-up.",
  });
  retest.decision = "Both shifts met the original criterion.";
  retest.evidence = [10];
  review(record, "Retest Reviewer", "ok", [10], /Comparable scope.*1 new public/);
  assert.deepEqual(gaps(record, true), []);
  assert.equal(project(record).findings[0].followup.status, "closed");
});
