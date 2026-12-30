import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";

import { parseFindingEvidence } from "./finding-evidence.ts";
import { evidenceCountLabel, findingReportMarkdown } from "./finding-report.ts";
import assert from "node:assert/strict";
import test from "node:test";

const report = "## Evidence\n\n```http\nHTTP/1.1 200 OK\n```";

test("evidence separates the author from PoC text and decodes escaped quotes and newlines once", () => {
  const raw = String.raw`{"by":"planner","poc":"PoC: \"April\"\nLine two\nC:\\notes"}`;
  assert.deepEqual(parseFindingEvidence(raw), {
    author: "planner",
    content: 'PoC: "April"\nLine two\nC:\\notes',
    fields: [],
  });
});

test("extra evidence stays in source order, including nested data, falsy values and references", () => {
  const extra = {
    evidence: "First observation",
    steps: ["Compare counts", "Read the export"],
    request: { page: 0 },
    response: { archived: false, note: null },
    traffic_ids: [3, 5],
    fact_ids: ["a"],
    other: [{ label: "April" }],
  };
  assert.deepEqual(parseFindingEvidence(JSON.stringify({ ...extra, poc: "Summary" })), {
    content: "Summary",
    fields: Object.entries(extra),
  });
  assert.deepEqual(parseFindingEvidence('{"evidence":"Notes","by":["reviewer"]}'), {
    content: "Notes",
    fields: [["by", ["reviewer"]]],
  });
});

test("plain text, Markdown and malformed JSON retain their original spacing", () => {
  for (const text of ["  plain text\r\n", "**Notes**\n\n- One", '{"poc": "unfinished"']) {
    assert.deepEqual(parseFindingEvidence(text), { content: text, fields: [] });
  }
});

test("blank evidence is absent, while JSON arrays and scalar values remain inspectable", () => {
  for (const blank of [null, undefined, "", " \n\t"]) assert.equal(parseFindingEvidence(blank), null);
  for (const content of [0, false, null, "line\ntwo", ["one", { by: "reviewer" }]]) {
    assert.deepEqual(parseFindingEvidence(JSON.stringify(content)), { content, fields: [] });
  }
});

test("the initial evidence preview renders Markdown and treats embedded HTML as text", async () => {
  const { FindingEvidenceView } = await import("@/components/finding-evidence-view");
  const evidence = JSON.stringify({
    by: "planner",
    poc: "**Count**\n\n```\n23 rows\n```\n\n<mark>Recorded</mark>",
    response: "<button>Original</button>",
    fact_ids: [3, 5],
  });
  const html = renderToStaticMarkup(createElement(FindingEvidenceView, { finding: { evidence } }));
  assert.match(html, /Recorded by planner/);
  assert.match(html, /<strong[^>]*>Count<\/strong>/);
  assert.match(html, /<code[^>]*>23 rows\n<\/code>/);
  assert.match(html, /&lt;mark&gt;Recorded&lt;\/mark&gt;/);
  assert.match(html, /&lt;button&gt;Original&lt;\/button&gt;/);
  assert.match(html, /3, 5/);
  assert.doesNotMatch(html, /<mark>|&quot;poc&quot;/);
});

test("a displayed or copied HTTP excerpt keeps the finding's linked traffic context", () => {
  const unbound = findingReportMarkdown({ report, traffic_count: 0 });
  assert.match(unbound, /^> ARTEX 2\.0 · Evidence Review/);
  assert.match(unbound, /No Linked Traffic/);
  assert.doesNotMatch(unbound, /See linked traffic/);
  assert.ok(unbound.endsWith(report));

  const bound = findingReportMarkdown({ report, traffic_count: 2 });
  assert.match(bound, /Traffic Evidence: 2/);
  assert.match(bound, /See linked traffic/);
  assert.ok(bound.endsWith(report));

  const unknown = findingReportMarkdown({ report });
  assert.doesNotMatch(unknown, /See linked traffic/);
  assert.doesNotMatch(unknown, /No Linked Traffic|Traffic Evidence: 0/);
  assert.ok(unknown.endsWith(report));
});

test("an absent or blank report stays empty even when traffic is linked", () => {
  for (const report of [undefined, "", "  \n"]) {
    assert.equal(findingReportMarkdown({ report, traffic_count: 1 }), "");
  }
});

test("the stale-evidence notice leads copied and displayed reports without changing the author's Markdown", () => {
  const stale = findingReportMarkdown({ report, report_stale: true, traffic_count: 2 });
  assert.match(stale, /^> Traffic evidence has changed/);
  assert.match(stale, /Traffic Evidence: 2/);
  assert.ok(stale.endsWith(report));
  assert.doesNotMatch(findingReportMarkdown({ report }), /pending an update/);
  assert.equal(findingReportMarkdown({ report: " ", report_stale: true }), "");
});

test("review guidance distinguishes missing evidence, invalid counts, and stale reports", () => {
  for (const traffic_count of [undefined, -1, 1.5, NaN, Infinity, "1", null]) {
    const text = findingReportMarkdown({ report, traffic_count });
    assert.match(text, /number of linked records is unavailable/);
    assert.match(text, /unverified/);
    assert.doesNotMatch(text, /No Linked Traffic|See linked traffic/);
  }
  assert.match(findingReportMarkdown({ report, traffic_count: 0 }), /unverified/);
  assert.match(findingReportMarkdown({ report, traffic_count: 1 }), /count alone cannot establish accuracy/);
  const changed = findingReportMarkdown({ report, traffic_count: 1, report_stale: true });
  assert.match(changed, /unverified/);
  assert.ok(changed.endsWith(report));
});

test("evidence labels distinguish missing, invalid, and zero counts", () => {
  for (const value of [undefined, null, -1, 0.5, "0", Infinity]) {
    assert.match(evidenceCountLabel(value), /unavailable/);
  }
  assert.equal(evidenceCountLabel(0), "Traffic Evidence: 0");
  assert.equal(evidenceCountLabel(4), "Traffic Evidence: 4");
});
