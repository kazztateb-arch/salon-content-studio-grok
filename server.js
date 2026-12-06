// Local development server: serves public/ and POST /api/generate.
// No dependencies. Run: npm start  (reads .env if present)
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { generatePosts, rateLimited, checkPasscode } from "./lib/generate.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(root, "public");

// Minimal .env loader (KEY=VALUE lines). Existing environment variables win.
const envPath = join(root, ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

async function readBody(req, limit = 6 * 1024 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error("リクエストが大きすぎます。"), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/api/generate") {
    if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
    const ip = req.socket.remoteAddress || "local";
    if (rateLimited(ip)) return sendJson(res, 429, { error: "利用回数の上限に達しました。" });
    if (!checkPasscode(req.headers["x-demo-passcode"])) return sendJson(res, 401, { error: "パスコードが違います。" });
    try {
      const body = JSON.parse(await readBody(req));
      return sendJson(res, 200, await generatePosts(body));
    } catch (err) {
      if (err.detail) console.error("xAI error:", err.upstreamStatus, err.detail);
      return sendJson(res, err.status || 500, { error: err.message || "エラーが発生しました。" });
    }
  }

  // Static files
  const rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  const filePath = normalize(join(publicDir, rel));
  if (!filePath.startsWith(publicDir)) return sendJson(res, 403, { error: "forbidden" });
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "Content-Type": TYPES[extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, () => {
  const mode = process.env.XAI_MOCK === "1" ? " (mock mode)" : "";
  console.log(`CONTENT STUDIO running at http://localhost:${port}${mode}`);
});
