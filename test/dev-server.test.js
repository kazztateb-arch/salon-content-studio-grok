import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "../dev-server.js";
import { resetLimits } from "../lib/limits.js";

let server;
let base;

before(async () => {
  resetLimits();
  server = createServer({ env: { XAI_MOCK: "1" } });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const get = (path) => fetch(base + path);

test("serves only the page; other files and traversal attempts are 404", async () => {
  assert.equal((await get("/")).status, 200);
  assert.equal((await get("/index.html")).status, 200);
  for (const p of ["/../.env", "/%2e%2e/.env", "/..%2f.env", "/.env", "/package.json", "/lib/generate.js", "/public/index.html", "/dev-server.js", "//etc/passwd"]) {
    const res = await get(p);
    assert.equal(res.status, 404, p);
    assert.doesNotMatch(await res.text(), /XAI_API_KEY|import /, p);
  }
});

test("API works end to end in mock mode; bad JSON → 400; too large → 413", async () => {
  const post = (body) => fetch(base + "/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  const ok = await post(JSON.stringify({ note: "ボブにグレージュ" }));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).posts.length, 3);
  assert.equal((await post("{oops")).status, 400);
  assert.equal((await post("x".repeat(3 * 1024 * 1024 + 10))).status, 413);
  assert.equal((await get("/api/generate")).status, 405);
  assert.deepEqual(await (await get("/api/config")).json(), { imageEnabled: false });
});

test("dev server binds to 127.0.0.1 by default", () => {
  const src = readFileSync(new URL("../dev-server.js", import.meta.url), "utf8");
  assert.match(src, /process\.env\.HOST \|\| "127\.0\.0\.1"/);
});

test("secrets are kept out of git and out of Vercel uploads", () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").split(/\r?\n/);
  for (const f of [".gitignore", ".vercelignore"]) {
    const lines = read(f);
    assert.ok(lines.includes(".env"), `${f} has .env`);
    assert.ok(lines.includes(".env.*"), `${f} has .env.*`);
    assert.ok(lines.includes("!.env.example"), `${f} keeps .env.example`);
  }
});

test("Vercel will not pick up a root server entrypoint", async () => {
  const { existsSync } = await import("node:fs");
  for (const name of ["server.js", "index.js", "app.js", "server.mjs", "index.mjs", "app.mjs"]) {
    assert.equal(existsSync(new URL(`../${name}`, import.meta.url)), false, name);
  }
  // The project preset was auto-set to "Node" (server app); vercel.json pins it to static + api/.
  const vc = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(vc.framework, null);
  assert.equal(vc.outputDirectory, "public");
});
