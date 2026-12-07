// One request handler shared by the local server and the Vercel functions, so both
// behave the same way (same checks, same order, same error messages).
//
// Order matters: cheap checks that reject bad requests come first, and only a request
// that passed every check is counted against the rate limits and sent to Grok.
import { settings } from "./config.js";
import { generatePosts, validate } from "./generate.js";
import { checkRate } from "./limits.js";

const RATE_MSG = {
  ip: "利用回数の上限（1時間あたり）に達しました。しばらくしてからお試しください。",
  global: "デモ全体の利用上限に達しました。しばらくしてからお試しください。",
};
const BAD_REQUEST = "リクエストの形式が正しくありません。";

// Text-only requests are small (note ≤ 1000 chars). Photos need room for a ~1280px JPEG.
export const MAX_BODY_TEXT = 16 * 1024;
export const MAX_BODY_IMAGE = 3 * 1024 * 1024;

const header = (headers, name) => {
  const v = headers?.[name];
  return String(Array.isArray(v) ? v[0] : v ?? "").trim();
};

// Refuse requests sent from another website (they would spend our budget from a visitor's browser).
function isCrossSite(headers) {
  if (header(headers, "sec-fetch-site").toLowerCase() === "cross-site") return true;
  const origin = header(headers, "origin");
  if (!origin) return false; // non-browser clients (curl) send no Origin; the rate limits still apply
  let originHost;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return true;
  }
  const hosts = [header(headers, "host"), header(headers, "x-forwarded-host")].map((h) => h.toLowerCase()).filter(Boolean);
  return !hosts.includes(originHost);
}

function bodySize(body) {
  if (body === undefined || body === null) return 0;
  if (typeof body === "string") return Buffer.byteLength(body);
  if (Buffer.isBuffer(body)) return body.length;
  try {
    return Buffer.byteLength(JSON.stringify(body));
  } catch {
    return Infinity;
  }
}

// body: a string / Buffer (raw JSON) or an already-parsed object. bodyError: the platform could not parse it.
export async function handleGenerate({ method, headers = {}, body, bodyError = false, ip, env = process.env, log = console }) {
  if (method !== "POST") return { status: 405, headers: { Allow: "POST" }, json: { error: "POST only" } };
  const cfg = settings(env);

  if (!/^application\/json\s*(;|$)/i.test(header(headers, "content-type"))) {
    return { status: 415, json: { error: "Content-Type は application/json にしてください。" } };
  }
  if (isCrossSite(headers)) return { status: 403, json: { error: "このサイト以外からは利用できません。" } };
  if (bodySize(body) > (cfg.imageEnabled ? MAX_BODY_IMAGE : MAX_BODY_TEXT)) {
    return { status: 413, json: { error: "リクエストが大きすぎます。" } };
  }

  if (bodyError) return { status: 400, json: { error: BAD_REQUEST } };
  let parsed = body;
  if (typeof body === "string" || Buffer.isBuffer(body)) {
    try {
      parsed = JSON.parse(String(body));
    } catch {
      return { status: 400, json: { error: BAD_REQUEST } };
    }
  }

  if (cfg.passcode) {
    const given = header(headers, "x-demo-passcode");
    if (given !== cfg.passcode) return { status: 401, json: { error: "パスコードが違います。" } };
  }

  try {
    validate(parsed, cfg);
  } catch (err) {
    return { status: Number.isInteger(err.status) ? err.status : 400, json: { error: err.message || BAD_REQUEST } };
  }

  // Only valid requests reach this point, so junk requests cannot use up the limits.
  const rate = checkRate(ip, cfg);
  if (!rate.ok) return { status: 429, json: { error: RATE_MSG[rate.scope] } };

  try {
    return { status: 200, json: await generatePosts(parsed, env) };
  } catch (err) {
    const status = Number.isInteger(err.status) ? err.status : 500;
    // Log the status and kind only — never the request text or the upstream reply.
    if (status >= 500) log.error("generate failed:", status, err.kind || "internal", err.upstreamStatus || "");
    // 500 = our side; never show internal names or details to the visitor.
    const message = status === 500
      ? (err.kind ? "サーバーの設定に問題があります。" : "エラーが発生しました。")
      : err.message;
    return { status, json: { error: message } };
  }
}

export function handleConfig(env = process.env) {
  return { status: 200, headers: { "Cache-Control": "no-store" }, json: { imageEnabled: settings(env).imageEnabled } };
}
