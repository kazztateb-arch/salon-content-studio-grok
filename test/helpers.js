// Test helpers. All notes and posts here are made up — no real customer data.

export const okBody = (posts) => ({
  output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ posts }) }] }],
});

export const threePosts = (overrides = {}) =>
  ["仕上がり", "悩み解決", "お手入れ"].map((angle, i) => ({
    angle,
    text: `架空の投稿本文${i + 1}。やわらかいグレージュに仕上げました。`,
    hashtags: ["#美容室", "#グレージュ"],
    ...overrides,
  }));

export function withFetch(impl, fn) {
  const orig = globalThis.fetch;
  globalThis.fetch = impl;
  return Promise.resolve().then(fn).finally(() => (globalThis.fetch = orig));
}

export const jsonResponse = (obj, status = 200) => new Response(JSON.stringify(obj), { status });

// Minimal image headers (enough for the size check; not viewable images).
export function png(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

export function jpeg(w, h) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(h, 5);
  sof.writeUInt16BE(w, 7);
  sof[9] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

export function webpVp8x(w, h) {
  const b = Buffer.alloc(30);
  b.write("RIFF", 0, "ascii");
  b.writeUInt32LE(22, 4);
  b.write("WEBP", 8, "ascii");
  b.write("VP8X", 12, "ascii");
  b.writeUInt32LE(10, 16);
  b.writeUIntLE(w - 1, 24, 3);
  b.writeUIntLE(h - 1, 27, 3);
  return b;
}

export const dataUrl = (mime, buf) => `data:image/${mime};base64,${buf.toString("base64")}`;
