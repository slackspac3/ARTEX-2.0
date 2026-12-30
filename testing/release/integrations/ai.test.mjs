import assert from "node:assert/strict";
import test from "node:test";
import { run } from "./live.mjs";

const env = {
  ARTEX_LIVE_TESTS: "1", ARTEX_TEST_AI_URL: "https://model.invalid/chat/completions",
  ARTEX_TEST_AI_MODEL: "fixture", ARTEX_TEST_AI_KEY: "test-only",
  GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/main",
};
function answer() {
  return {
    response1: { verdict: "supported", reason: "within_limit", ids: [2, 5] },
    response2: { verdict: "unverified", reason: "notice_only", ids: [3, 7] },
    availability: { verdict: "unverified", reason: "out_of_scope", ids: [9] },
  };
}
function response(value) {
  return { model: "fixture", choices: [{ finish_reason: "stop", message: {
    role: "assistant", content: JSON.stringify(value),
  } }] };
}

test("Bounded AI evaluation requires a supported claim and two justified uncertainties", async () => {
  const calls = [];
  const code = await run("ai", env, async (...args) => {
    calls.push(args);
    return response(answer());
  });
  assert.equal(code, 0);
  assert.equal(calls.length, 1);
  const [[url, key, body]] = calls;
  assert.equal(url, env.ARTEX_TEST_AI_URL);
  assert.equal(key, env.ARTEX_TEST_AI_KEY);
  assert.equal(body.max_tokens, 256);
  assert.equal(body.model, "fixture");
  assert.equal(body.messages.length, 2);
  assert.deepEqual(JSON.parse(body.messages[1].content).map(e => e.id), [2, 3, 5, 7, 9]);
});

test("Reject unsupported conclusions, invented evidence, omissions and extra material", async () => {
  for (const change of [
    a => a.availability.verdict = "supported",
    a => a.response2.reason = "within_limit",
    a => a.response2.ids.push(8),
    a => a.response1.ids = [5],
    a => delete a.availability,
    a => a.explanation = "Unexpected text",
  ]) {
    const result = answer();
    change(result);
    assert.equal(await run("ai", env, async () => response(result)), 1);
  }
});

test("Reject missing attribution, truncation, malformed replies and transport errors", async () => {
  const value = response(answer());
  const choice = value.choices[0];
  for (const invalid of [
    {}, { ...value, model: "unknown" }, { ...value, choices: [choice, choice] },
    { ...value, choices: [{ ...choice, finish_reason: "length" }] },
    { ...value, choices: [{ ...choice, message: { role: "assistant", content: "invalid" } }] },
  ]) assert.equal(await run("ai", env, async () => invalid), 1);
  let calls = 0;
  assert.equal(await run("ai", env, () => { calls++; throw Error("synthetic private detail"); }), 1);
  assert.equal(calls, 1);
});

test("Missing opt-in, missing credentials and untrusted CI refs never call a provider", async () => {
  let calls = 0;
  for (const partial of [
    { ARTEX_LIVE_TESTS: "" }, { ARTEX_TEST_AI_KEY: "" }, { ARTEX_TEST_AI_MODEL: "" },
    { GITHUB_EVENT_NAME: "pull_request" }, { GITHUB_REF: "refs/heads/other" },
  ]) assert.equal(await run("ai", { ...env, ...partial }, () => calls++), 78);
  assert.equal(calls, 0);
});
