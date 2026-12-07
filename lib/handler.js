// One request handler shared by the local server and the Vercel functions, so both
// behave the same way (same checks, same order, same error messages).
import { settings } from "./config.js";
import { generatePosts } from "./generate.js";
import { checkRate } from "./limits.js";

const RATE_MSG = {
  ip: "利用回数の上限（1時間あたり）に達しました。しばらくしてからお試しください。",
  global: "デモ全体の利用上限に達しました。しばらくしてからお試しください。",
};

// body: a string (raw JSON) or an already-parsed object. bodyError: the platform could not parse it.
export async function handleGenerate({ method, headers = {}, body, bodyError = false, ip, env = process.env, log = console }) {
  if (method !== "POST") return { status: 405, headers: { Allow: "POST" }, json: { error: "POST only" } };
  const cfg = settings(env);

  const rate = checkRate(ip, cfg);
  if (!rate.ok) return { status: 429, json: { error: RATE_MSG[rate.scope] } };

  if (cfg.passcode) {
    const given = headers["x-demo-passcode"];
    if (typeof given !== "string" || given.trim() !== cfg.passcode) return { status: 401, json: { error: "パスコードが違います。" } };
  }

  let parsed = body;
  if (bodyError) return { status: 400, json: { error: "リクエストの形式が正しくありません。" } };
  if (typeof body === "string" || Buffer.isBuffer(body)) {
    try {
      parsed = JSON.parse(String(body));
    } catch {
      return { status: 400, json: { error: "リクエストの形式が正しくありません。" } };
    }
  }

  try {
    return { status: 200, json: await generatePosts(parsed, env) };
  } catch (err) {
    const status = Number.isInteger(err.status) ? err.status : 500;
    // Log the status and kind only — never the request text or the upstream reply.
    if (status >= 500) log.error("generate failed:", status, err.kind || "internal", err.upstreamStatus || "");
    return { status, json: { error: status === 500 && !err.status ? "エラーが発生しました。" : err.message } };
  }
}

export function handleConfig(env = process.env) {
  return { status: 200, headers: { "Cache-Control": "no-store" }, json: { imageEnabled: settings(env).imageEnabled } };
}
