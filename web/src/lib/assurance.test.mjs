import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { executiveReport, explain } from "./assurance.ts";

const snapshot = {
  workspace: "example",
  asOf: "2026-08-09T01:02:03.000Z",
  counts: { total: 7, pending: 1, recommended: 1, approved: 2, returned: 2, changed: 1, outdated: 2, unlinked: 5 },
};

test("a summary never forwards extra fields, item data, or audit identities", () => {
  const output = executiveReport({
    ...snapshot, items: [{ id: "secret" }], actor: "secret", counts: { ...snapshot.counts, text: "secret" },
  });
  assert.doesNotMatch(JSON.stringify(output), /secret/);
  assert.equal(output.title, "ARTEX 2.0 Executive Review Summary");
  assert.deepEqual(output.counts, snapshot.counts);
  for (const approved of [-1, 0, 2.25, "2", NaN]) {
    assert.throws(() => executiveReport({ ...snapshot, counts: { ...snapshot.counts, approved } }));
  }
  assert.throws(() => executiveReport({ ...snapshot, workspace: "invalid/name" }));
});

test("evidence presence, contrary information, and automated verification are independent", () => {
  const fields = explain({links: 2, contrary: true, evidence: true, verified: false, report: "outdated", rationale: false, active: true});
  assert.deepEqual(fields.filter((field) => !field.pass).map((field) => field.label),
    ["Report Version", "Automated Check", "Confidence Rationale", "Counterevidence"]);
});

test("each panel page has an explanation, including full-width detail pages", () => {
  const main = new URL("../app/(main)/", import.meta.url);
  const source = readFileSync(new URL("_components/ai-transparency.tsx", main), "utf8");
  const layout = readFileSync(new URL("_components/main-content.tsx", main), "utf8");
  assert.equal(layout.match(/<Transparency pathname=/g)?.length, 2);
  const pages = readdirSync(main, {recursive: true}).map((p) => p.replaceAll("\\", "/")).filter((p) => p.endsWith("/page.tsx"));
  assert.ok(pages.length > 20);
  for (const file of pages) {
    const path = "/" + file.slice(0, -"/page.tsx".length);
    assert.ok(source.includes(JSON.stringify(path)), path);
  }
});
