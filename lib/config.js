// Reading environment variables safely. A bad value falls back to the default
// instead of silently turning a limit off (e.g. Number("abc") is NaN).

export function intEnv(value, fallback, min, max) {
  if (value === undefined || value === null) return fallback;
  const s = String(value).trim();
  if (!/^\d+$/.test(s)) return fallback;
  const n = Number(s);
  return n >= min && n <= max ? n : fallback;
}

export function boolEnv(value) {
  const s = String(value ?? "").trim().toLowerCase();
  return s === "1" || s === "true";
}

export function settings(env = process.env) {
  return {
    mock: boolEnv(env.XAI_MOCK),
    apiKey: String(env.XAI_API_KEY ?? "").trim(),
    model: String(env.XAI_MODEL ?? "").trim() || "grok-4.20-0309-non-reasoning",
    maxOutputTokens: intEnv(env.XAI_MAX_OUTPUT_TOKENS, 1500, 200, 3000),
    imageEnabled: boolEnv(env.IMAGE_INPUT_ENABLED),
    ratePerHour: intEnv(env.RATE_LIMIT_PER_HOUR, 10, 1, 100),
    globalPerHour: intEnv(env.GLOBAL_LIMIT_PER_HOUR, 60, 1, 1000),
    passcode: String(env.DEMO_PASSCODE ?? "").trim(),
  };
}

// Time limits for one request (ms).
export const CALL_TIMEOUT_MS = 20_000;
export const TOTAL_DEADLINE_MS = 30_000;
