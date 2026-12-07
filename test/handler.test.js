import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleGenerate, handleConfig, MAX_BODY_TEXT } from "../lib/handler.js";
import { resetLimits } from "../lib/limits.js";
import { withFetch, okBody, threePosts, jsonResponse } from "./helpers.js";

beforeEach(resetLimits);
const MOCK = { XAI_MOCK: "1" };
const silent = { error() {} };
const JSON_CT = { "content-type": "application/json" };
const run = (o = {}) =>
  handleGenerate({ method: "POST", ip: "1.1.1.1", env: MOCK, log: silent, ...o, headers: { ...JSON_CT, ...(o.headers || {}) } });
const NOTE = JSON.stringify({ note: "ボブにグレージュ" });

test("GET → 405 with Allow header", async () => {
  const r = await handleGenerate({ method: "GET", ip: "x", env: MOCK });
  assert.equal(r.status, 405);
  assert.equal(r.headers.Allow, "POST");
});

test("Content-Type must be application/json → otherwise 415", async () => {
  for (const ct of [undefined, "text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "application/jsonx"]) {
    const r = await handleGenerate({ method: "POST", ip: "c", env: MOCK, log: silent, headers: ct ? { "content-type": ct } : {}, body: NOTE });
    assert.equal(r.status, 415, String(ct));
  }
  assert.equal((await run({ headers: { "content-type": "application/json; charset=utf-8" }, body: NOTE })).status, 200);
});

test("requests from another website → 403; same site and non-browser clients pass", async () => {
  const host = { host: "demo.example.app" };
  assert.equal((await run({ headers: { ...host, "sec-fetch-site": "cross-site" }, body: NOTE })).status, 403);
  assert.equal((await run({ headers: { ...host, origin: "https://evil.example" }, body: NOTE })).status, 403);
  assert.equal((await run({ headers: { ...host, origin: "null" }, body: NOTE })).status, 403);
  assert.equal((await run({ headers: { ...host, origin: "https://demo.example.app", "sec-fetch-site": "same-origin" }, body: NOTE })).status, 200);
  assert.equal((await run({ headers: { host: "internal", "x-forwarded-host": "demo.example.app", origin: "https://demo.example.app" }, body: NOTE })).status, 200);
  assert.equal((await run({ headers: host, body: NOTE })).status, 200, "no Origin (curl) is allowed; limits still apply");
});

test("body size: over 16KB → 413 when photos are off (string and parsed object)", async () => {
  const big = { note: "ボブ", pad: "x".repeat(MAX_BODY_TEXT) };
  assert.equal((await run({ body: JSON.stringify(big) })).status, 413);
  assert.equal((await run({ body: big })).status, 413);
});

test("unknown keys → 400", async () => {
  assert.equal((await run({ body: JSON.stringify({ note: "ボブ", extra: 1 }) })).status, 400);
});

test("malformed JSON → 400 (not 500)", async () => {
  assert.equal((await run({ body: "{bad" })).status, 400);
  assert.equal((await run({ bodyError: true })).status, 400);
  assert.equal((await run({ body: "[]" })).status, 400);
  assert.equal((await run({ body: "null" })).status, 400);
});

test("valid request in mock mode → 200 with three posts", async () => {
  const r = await run({ body: NOTE });
  assert.equal(r.status, 200);
  assert.equal(r.json.posts.length, 3);
  assert.equal((await run({ body: { note: "ボブ" } })).status, 200, "already-parsed body (Vercel) works too");
  assert.equal((await run({ body: Buffer.from(NOTE) })).status, 200, "Buffer body works too");
});

test("rate limit → 429 from the 11th valid request (default 10/hour)", async () => {
  for (let i = 0; i < 10; i++) assert.equal((await run({ body: NOTE })).status, 200);
  const r = await run({ body: NOTE });
  assert.equal(r.status, 429);
  assert.match(r.json.error, /1時間/);
});

test("invalid requests do not use up the rate limits", async () => {
  const env = { ...MOCK, GLOBAL_LIMIT_PER_HOUR: "5" };
  for (let i = 0; i < 30; i++) {
    await run({ env, ip: `bad-${i}`, body: "{bad" });
    await run({ env, ip: `bad-${i}`, body: JSON.stringify({ note: "" }) });
    await run({ env, ip: `bad-${i}`, headers: { "content-type": "text/plain" }, body: NOTE });
  }
  for (let i = 0; i < 5; i++) assert.equal((await run({ env, ip: `good-${i}`, body: NOTE })).status, 200);
  assert.equal((await run({ env, ip: "good-x", body: NOTE })).status, 429, "only valid requests were counted");
});

test("passcode: required only when DEMO_PASSCODE is set; spaces are ignored; failures not counted", async () => {
  const env = { ...MOCK, DEMO_PASSCODE: " pass123\n", RATE_LIMIT_PER_HOUR: "1" };
  assert.equal((await run({ env, body: NOTE })).status, 401);
  assert.equal((await run({ env, body: NOTE, headers: { "x-demo-passcode": "nope" } })).status, 401);
  assert.equal((await run({ env, body: NOTE, headers: { "x-demo-passcode": "pass123 " } })).status, 200);
});

test("errors: only status and kind are logged — never the note or upstream text", async () => {
  const logged = [];
  const log = { error: (...a) => logged.push(a.join(" ")) };
  await withFetch(async () => new Response("upstream echo: 架空メモ本文", { status: 500 }), async () => {
    const r = await run({ env: { XAI_API_KEY: "k" }, log, body: '{"note":"架空メモ本文"}' });
    assert.equal(r.status, 502);
  });
  assert.equal(logged.length, 1);
  assert.doesNotMatch(logged[0], /架空メモ本文|upstream echo/);
  assert.match(logged[0], /502 upstream 500/);
});

test("500 errors never show internal names; the log keeps the kind", async () => {
  const logged = [];
  const log = { error: (...a) => logged.push(a.join(" ")) };
  for (const env of [{}, { XAI_API_KEY: "" }]) {
    const r = await run({ env, log, body: NOTE });
    assert.equal(r.status, 500);
    assert.equal(r.json.error, "サーバーの設定に問題があります。");
    assert.doesNotMatch(r.json.error, /XAI_API_KEY|\.env/);
  }
  assert.match(logged[0], /config_missing_key/);
  await withFetch(async () => ({ ok: true, json: async () => { throw new RangeError("internal detail"); } }), async () => {
    const r = await run({ env: { XAI_API_KEY: "k" }, body: NOTE });
    assert.equal(r.status, 502);
    assert.doesNotMatch(r.json.error, /internal detail/);
  });
  await withFetch(async () => jsonResponse(okBody(threePosts())), async () => {
    const r = await run({ env: { XAI_API_KEY: "k" }, body: NOTE });
    assert.equal(r.status, 200);
  });
});

test("config endpoint reports whether photos are enabled", () => {
  assert.deepEqual(handleConfig({}).json, { imageEnabled: false });
  assert.deepEqual(handleConfig({ IMAGE_INPUT_ENABLED: "1" }).json, { imageEnabled: true });
});
