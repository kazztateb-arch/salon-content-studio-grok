import { test } from "node:test";
import assert from "node:assert/strict";
import { generatePosts } from "../lib/generate.js";

const okBody = (posts) => ({
  output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ posts }) }] }],
});

function withFetch(impl, fn) {
  const orig = globalThis.fetch;
  globalThis.fetch = impl;
  return fn().finally(() => (globalThis.fetch = orig));
}

test("mock mode returns three posts", async () => {
  const r = await generatePosts({ note: "テスト" }, { XAI_MOCK: "1" });
  assert.equal(r.posts.length, 3);
  assert.equal(r.meta.model, "mock");
});

test("rejects empty note and bad image", async () => {
  await assert.rejects(generatePosts({ note: " " }, { XAI_MOCK: "1" }), /施術メモ/);
  await assert.rejects(generatePosts({ note: "a", image: "data:text/plain;base64,xx" }, { XAI_MOCK: "1" }), /JPEG/);
});

test("calls xAI Responses API with key, model and system prompt", async () => {
  let seen;
  await withFetch(async (url, opts) => {
    seen = { url, opts, body: JSON.parse(opts.body) };
    return new Response(JSON.stringify(okBody([{ angle: "a", text: "本文", hashtags: ["美容室"] }])), { status: 200 });
  }, async () => {
    const r = await generatePosts({ note: "メモ", platform: "x", tone: "polite" }, { XAI_API_KEY: "k", XAI_MODEL: "m" });
    assert.equal(r.posts[0].hashtags[0], "#美容室");
  });
  assert.equal(seen.url, "https://api.x.ai/v1/responses");
  assert.equal(seen.opts.headers.Authorization, "Bearer k");
  assert.equal(seen.body.model, "m");
  assert.equal(seen.body.input[0].role, "system");
  assert.match(seen.body.input[0].content, /140字/);
});

test("retries text-only when the image request is rejected", async () => {
  const calls = [];
  await withFetch(async (_url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push(body);
    if (calls.length === 1) return new Response("image not supported", { status: 400 });
    return new Response(JSON.stringify(okBody([{ angle: "a", text: "本文", hashtags: [] }])), { status: 200 });
  }, async () => {
    const r = await generatePosts(
      { note: "メモ", image: "data:image/jpeg;base64,AAAA" },
      { XAI_API_KEY: "k" },
    );
    assert.equal(r.meta.usedImage, false);
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].input[1].content.length, 2);
  assert.equal(calls[1].input[1].content.length, 1);
});

test("parses JSON wrapped in extra text", async () => {
  await withFetch(async () => new Response(JSON.stringify({
    output: [{ type: "message", content: [{ type: "output_text", text: "はい：\n```json\n{\"posts\":[{\"angle\":\"x\",\"text\":\"t\",\"hashtags\":[]}]}\n```" }] }],
  }), { status: 200 }), async () => {
    const r = await generatePosts({ note: "メモ" }, { XAI_API_KEY: "k" });
    assert.equal(r.posts[0].text, "t");
  });
});

test("missing API key gives a clear error", async () => {
  await assert.rejects(generatePosts({ note: "メモ" }, {}), /XAI_API_KEY/);
});
