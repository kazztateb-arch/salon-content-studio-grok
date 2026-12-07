// In-memory rate limits. Per instance only: on Vercel each warm instance keeps its own
// counts, so this is a first line of defence. The hard stops are the Vercel WAF rule and
// the xAI spending cap.
const HOUR = 60 * 60 * 1000;
const perIp = new Map();
let globalHits = [];
let lastPrune = 0;

export function checkRate(ip, { ratePerHour, globalPerHour }, now = Date.now()) {
  const since = now - HOUR;
  globalHits = globalHits.filter((t) => t > since);
  if (globalHits.length >= globalPerHour) return { ok: false, scope: "global" };

  const key = ip || "unknown";
  const list = (perIp.get(key) || []).filter((t) => t > since);
  if (list.length >= ratePerHour) {
    perIp.set(key, list);
    return { ok: false, scope: "ip" };
  }
  list.push(now);
  perIp.set(key, list);
  globalHits.push(now);
  // Sweep old entries at most once a minute, so a large map is not scanned on every request.
  if (perIp.size > 5000 && now - lastPrune > 60_000) {
    lastPrune = now;
    prune(since);
  }
  return { ok: true };
}

function prune(since) {
  for (const [k, v] of perIp) {
    const kept = v.filter((t) => t > since);
    if (kept.length) perIp.set(k, kept); else perIp.delete(k);
  }
}

export function resetLimits() {
  perIp.clear();
  globalHits = [];
  lastPrune = 0;
}

// Client IP. On Vercel, x-real-ip / x-vercel-forwarded-for are set by Vercel's edge.
// Locally, use the socket address (headers can be typed by anyone).
export function clientIp(headers, socketAddress, env = process.env) {
  const h = (name) => {
    const v = headers?.[name];
    return (Array.isArray(v) ? v[0] : v || "").split(",")[0].trim();
  };
  const ip = env.VERCEL
    ? h("x-real-ip") || h("x-vercel-forwarded-for") || h("x-forwarded-for")
    : socketAddress || "local";
  return ip && ip.length <= 64 ? ip : "unknown";
}
