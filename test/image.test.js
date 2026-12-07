import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectImage, MAX_IMAGE_BYTES } from "../lib/image.js";
import { png, jpeg, webpVp8x, dataUrl } from "./helpers.js";

test("reads real format and size from JPEG / PNG / WebP", () => {
  assert.deepEqual(pick(inspectImage(dataUrl("jpeg", jpeg(1280, 960)))), { format: "jpeg", width: 1280, height: 960 });
  assert.deepEqual(pick(inspectImage(dataUrl("png", png(640, 480)))), { format: "png", width: 640, height: 480 });
  assert.deepEqual(pick(inspectImage(dataUrl("webp", webpVp8x(300, 200)))), { format: "webp", width: 300, height: 200 });
});

test("rejects a file whose bytes do not match the claimed type", () => {
  assert.throws(() => inspectImage(dataUrl("jpeg", png(10, 10))), /一致しません/);
  assert.throws(() => inspectImage(dataUrl("png", Buffer.from("<svg onload=alert(1)>"))), /壊れている|対応していない/);
});

test("rejects other types, broken base64 and non-strings", () => {
  assert.throws(() => inspectImage("data:image/gif;base64,R0lGOD"), /JPEG・PNG・WebP/);
  assert.throws(() => inspectImage("data:text/plain;base64,xx"), /JPEG・PNG・WebP/);
  assert.throws(() => inspectImage("data:image/jpeg;base64,@@@@"), /壊れています/);
  assert.throws(() => inspectImage("data:image/jpeg;base64,"), /壊れています/);
  assert.throws(() => inspectImage(42), /形式/);
});

test("size limits: bytes, side length, total pixels", () => {
  assert.doesNotThrow(() => inspectImage(dataUrl("png", png(2048, 1953))));
  assert.throws(() => inspectImage(dataUrl("png", png(2049, 10))), /大きすぎます/);
  assert.throws(() => inspectImage(dataUrl("png", png(2048, 2048))), /大きすぎます/);
  assert.throws(() => inspectImage(dataUrl("png", png(0, 10))), /読み取れません/);
  const exact = Buffer.concat([png(10, 10), Buffer.alloc(MAX_IMAGE_BYTES - png(10, 10).length)]);
  assert.equal(exact.length, MAX_IMAGE_BYTES);
  assert.doesNotThrow(() => inspectImage(dataUrl("png", exact)), "exactly 2MB is allowed");
  const over = Buffer.concat([exact, Buffer.alloc(1)]);
  assert.throws(() => inspectImage(dataUrl("png", over)), /2MB/, "2MB + 1 byte is refused");
  const big = Buffer.concat([png(10, 10), Buffer.alloc(MAX_IMAGE_BYTES)]);
  assert.throws(() => inspectImage(dataUrl("png", big)), /2MB/);
});

const pick = ({ format, width, height }) => ({ format, width, height });
