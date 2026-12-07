// Check an uploaded photo by its actual bytes, not by the name it claims.
// No dependencies: reads the width/height straight from the file header.
import { httpError } from "./errors.js";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // the page sends ~1280px JPEGs (a few hundred KB)
export const MAX_SIDE = 2048;
export const MAX_PIXELS = 4_000_000;

const PREFIX = /^data:image\/(jpeg|png|webp);base64,/;

export function inspectImage(dataUrl) {
  if (typeof dataUrl !== "string") throw httpError(400, "画像の形式が正しくありません。");
  const m = dataUrl.match(PREFIX);
  if (!m) throw httpError(400, "画像はJPEG・PNG・WebPのみ使えます。");
  const b64 = dataUrl.slice(m[0].length);
  if (!b64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw httpError(400, "画像データが壊れています。");
  // Quick reject before decoding, then the exact check on the decoded bytes.
  if (b64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) throw httpError(400, "画像は2MB以内にしてください。");
  if (b64.length % 4 !== 0) throw httpError(400, "画像データが壊れています。");

  const buf = Buffer.from(b64, "base64");
  if (buf.length > MAX_IMAGE_BYTES) throw httpError(400, "画像は2MB以内にしてください。");
  const info = readHeader(buf);
  if (!info) throw httpError(400, "画像データが壊れているか、対応していない形式です。");
  if (info.format !== m[1]) throw httpError(400, "画像の中身と形式が一致しません。");
  if (info.width < 1 || info.height < 1) throw httpError(400, "画像のサイズを読み取れませんでした。");
  if (info.width > MAX_SIDE || info.height > MAX_SIDE || info.width * info.height > MAX_PIXELS) {
    throw httpError(400, `画像が大きすぎます（1辺${MAX_SIDE}px・${MAX_PIXELS / 10_000}万画素まで）。`);
  }
  return { ...info, bytes: buf.length };
}

function readHeader(b) {
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a &&
      b.toString("ascii", 12, 16) === "IHDR") {
    return { format: "png", width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return readJpeg(b);
  if (b.length >= 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    return readWebp(b);
  }
  return null;
}

function readJpeg(b) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) { i += 1; continue; } // fill byte
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof) return { format: "jpeg", height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    const len = b.readUInt16BE(i + 2);
    if (len < 2) return null;
    i += 2 + len;
  }
  return null;
}

function readWebp(b) {
  const chunk = b.toString("ascii", 12, 16);
  if (chunk === "VP8 ") {
    return { format: "webp", width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    const b1 = b[22], b2 = b[23], b3 = b[24], b4 = b[21];
    return {
      format: "webp",
      width: 1 + (((b1 & 0x3f) << 8) | b4),
      height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
    };
  }
  if (chunk === "VP8X") {
    return { format: "webp", width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  }
  return null;
}
