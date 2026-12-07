// Vercel function: GET /api/config — tells the page which features are on.
import { handleConfig } from "../lib/handler.js";

export default function handler(_req, res) {
  const out = handleConfig();
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.status(out.status).json(out.json);
}
