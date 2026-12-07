// Local development server: serves the page and the API on your own computer.
// Not used on Vercel (Vercel serves public/ and api/ directly).
// No dependencies. Run: npm start  (reads .env if present)
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { handleGenerate, handleConfig } from "./lib/handler.js";
import { clientIp } from "./lib/limits.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const MAX_BODY = 3 * 1024 * 1024;

// Only these files are served. Everything else is 404.
const STATIC = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
};

export function loadDotEnv(path = join(root, ".env")) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function send(res, { status, headers = {}, json }) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  res.end(JSON.stringify(json));
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return { tooLarge: true };
    chunks.push(chunk);
  }
  return { text: Buffer.concat(chunks).toString("utf8") };
}

export function createServer({ env = process.env, publicDir = join(root, "public") } = {}) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");

    if (url.pathname === "/api/generate") {
      const ip = clientIp(req.headers, req.socket.remoteAddress, env);
      if (req.method !== "POST") return send(res, await handleGenerate({ method: req.method, ip, env }));
      const body = await readBody(req);
      if (body.tooLarge) return send(res, { status: 413, json: { error: "リクエストが大きすぎます。" } });
      return send(res, await handleGenerate({ method: "POST", headers: req.headers, body: body.text, ip, env }));
    }
    if (url.pathname === "/api/config") return send(res, handleConfig(env));

    const entry = req.method === "GET" || req.method === "HEAD" ? STATIC[url.pathname] : null;
    if (!entry) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    try {
      const data = await readFile(join(publicDir, entry.file));
      res.writeHead(200, { "Content-Type": entry.type });
      res.end(req.method === "HEAD" ? undefined : data);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });
}

// Start only when run directly (tests import createServer without listening).
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  loadDotEnv();
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "127.0.0.1";
  createServer().listen(port, host, () => {
    const mode = process.env.XAI_MOCK === "1" ? " (mock mode)" : "";
    console.log(`CONTENT STUDIO running at http://${host}:${port}${mode}`);
    if (process.env.XAI_MOCK !== "1" && !String(process.env.XAI_API_KEY ?? "").trim()) {
      console.log("XAI_API_KEY is not set: put it in .env, or run `npm run mock`.");
    }
  });
}
