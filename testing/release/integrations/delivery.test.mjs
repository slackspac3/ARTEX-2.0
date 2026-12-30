import assert from "node:assert/strict";
import test from "node:test";
import { run, send } from "./live.mjs";
import sample from "./delivery.json" with { type: "json" };

const env = {
  ARTEX_LIVE_TESTS: "1", ARTEX_TEST_DELIVERY_URL: "https://receiver.invalid/receipts",
  ARTEX_TEST_DELIVERY_KEY: "fixture-only",
};

test("Only a fresh synthetic receipt and the matching acknowledgment verify delivery", async () => {
  const calls = [];
  const receive = async (url, key, body) => {
    calls.push({ url, key, body });
    return { accepted: true, id: body.id };
  };
  for (let i = 0; i < 2; i++) assert.equal(await run("delivery", env, receive), 0);
  assert.equal(calls.length, 2);
  assert.notEqual(calls[0].body.id, calls[1].body.id);
  for (const { url, key, body } of calls) {
    assert.equal(url, env.ARTEX_TEST_DELIVERY_URL);
    assert.equal(key, env.ARTEX_TEST_DELIVERY_KEY);
    assert.match(body.id, /^[a-f0-9-]{36}$/);
    assert.deepEqual({ ...body, id: sample.id }, sample);
    assert.deepEqual(Object.keys(body).sort(), ["event", "id", "message"]);
    assert.ok(!JSON.stringify(body).includes(key));
  }
});

test("Reject stale, refused, malformed or verbose receipts and never repeat live delivery", async () => {
  for (const reply of [
    () => null, () => ({ accepted: true, id: sample.id }),
    id => ({ accepted: false, id }), id => ({ accepted: true, id, reflected: "unexpected" }),
    () => { throw Error("synthetic timeout"); },
  ]) {
    let calls = 0;
    assert.equal(await run("delivery", env, (url, key, body) => { calls++; return reply(body.id); }), 1);
    assert.equal(calls, 1);
  }
});

test("Both the activation flag and receiver credentials are required", async () => {
  let calls = 0;
  for (const name of Object.keys(env)) {
    assert.equal(await run("delivery", { ...env, [name]: "" }, () => calls++), 78);
  }
  assert.equal(calls, 0);
});

test("Reject unsafe endpoint settings before any connection", async () => {
  for (const url of [
    "http://receiver.invalid/", "https://user@receiver.invalid/", "https://receiver.invalid/?secret=1",
    "https://receiver.invalid:444/", "https://127.0.0.1/test", "https://[::1]/", "https://localhost/",
  ]) await assert.rejects(send(url, "key", sample), /Invalid HTTPS/);
});
