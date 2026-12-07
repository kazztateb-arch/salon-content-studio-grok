// Vercel function: POST /api/generate
import { handleGenerate } from "../lib/handler.js";
import { clientIp } from "../lib/limits.js";

export const config = { maxDuration: 40 };

export default async function handler(req, res) {
  let body;
  let bodyError = false;
  try {
    body = req.body; // Vercel parses JSON lazily; a malformed body throws here.
  } catch {
    bodyError = true;
  }
  const out = await handleGenerate({
    method: req.method,
    headers: req.headers,
    body,
    bodyError,
    ip: clientIp(req.headers, req.socket?.remoteAddress),
  });
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.status(out.status).json(out.json);
}
