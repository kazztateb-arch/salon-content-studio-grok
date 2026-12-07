import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleGenerate, handleConfig } from "../lib/handler.js";
import { resetLimits } from "../lib/limits.js";
import { withFetch } from "./helpers.js";

beforeEach(resetLimits);
const MOCK = { XAI_MOCK: "1" };
const silent = { error() {} };
const run = (o) => handleGenerate({ method: "POST", ip: "1.1.1.1", env: MOCK, log: silent, ...o });

test("GET → 405 with Allow header", async () => {
  const r = await handleGenerate({ method: "GET", ip: "x", env: MOCK });
  assert.equal(r.status, 405);
  assert.equal(r.headers.Allow, "POST");
});

test("malformed JSON → 400 (not 500)", async () => {
  assert.equal((await run({ body: "{bad" })).status, 400);
  assert.equal((await run({ bodyError: true })).status, 400);
  assert.equal((await run({ body: "[]" })).status, 400);
  assert.equal((await run({ body: "null" })).status, 400);
});

test("valid request in mock mode → 200 with three posts", async () => {
  const r = await run({ body: JSON.stringify({ note: "ボブ" }) });
  assert.equal(r.status, 200);
  assert.equal(r.json.posts.length, 3);
  const r2 = await run({ body: { note: "ボブ" } });
  assert.equal(r2.status, 200, "already-parsed body (Vercel) works too");
});

test("rate limit → 429 from the 11th request (default 10/hour)", async () => {
  for (let i = 0; i < 10; i++) assert.equal((await run({ body: '{"note":"m"}' })).status, 200);
  const r = await run({ body: '{"note":"m"}' });
  assert.equal(r.status, 429);
  assert.match(r.json.error, /1時間/);
});

test("passcode: required only when DEMO_PASSCODE is set; spaces are ignored", async () => {
  const env = { ...MOCK, DEMO_PASSCODE: " pass123\n" };
  assert.equal((await run({ env, body: '{"note":"m"}' })).status, 401);
  assert.equal((await run({ env, body: '{"note":"m"}', headers: { "x-demo-passcode": "nope" } })).status, 401);
  assert.equal((await run({ env, body: '{"note":"m"}', headers: { "x-demo-passcode": "pass123 " } })).status, 200);
});

test("errors: only status and kind are logged — never the note or upstream text", async () => {
  const logged = [];
  const log = { error: (...a) => logged.push(a.join(" ")) };
  await withFetch(async () => new Response("upstream echo: 架空メモ本文", { status: 500 }), async () => {
    const r = await handleGenerate({ method: "POST", ip: "z", env: { XAI_API_KEY: "k" }, log, body: '{"note":"架空メモ本文"}' });
    assert.equal(r.status, 502);
  });
  assert.equal(logged.length, 1);
  assert.doesNotMatch(logged[0], /架空メモ本文|upstream echo/);
  assert.match(logged[0], /502 upstream 500/);
});

test("internal details never reach the user", async () => {
  await withFetch(async () => ({ ok: true, json: async () => { throw new RangeError("internal detail"); } }), async () => {
    const r = await handleGenerate({ method: "POST", ip: "y", env: { XAI_API_KEY: "k" }, log: silent, body: '{"note":"m"}' });
    assert.equal(r.status, 502);
    assert.doesNotMatch(r.json.error, /internal detail/);
  });
  await withFetch(async () => { throw Object.assign(new RangeError("stack secret"), { name: "Weird" }); }, async () => {
    const r = await handleGenerate({ method: "POST", ip: "y2", env: { XAI_API_KEY: "k" }, log: silent, body: '{"note":"m"}' });
    assert.ok(r.status >= 500);
    assert.doesNotMatch(r.json.error, /stack secret/);
  });
});

test("config endpoint reports whether photos are enabled", () => {
  assert.deepEqual(handleConfig({}).json, { imageEnabled: false });
  assert.deepEqual(handleConfig({ IMAGE_INPUT_ENABLED: "1" }).json, { imageEnabled: true });
});
