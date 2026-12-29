import { duration, empty, example, gaps, sorted, withoutEvent } from "./model.ts";
import assert from "node:assert/strict";
import test from "node:test";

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
