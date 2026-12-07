import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { checkRate, resetLimits, clientIp } from "../lib/limits.js";
import { intEnv, settings } from "../lib/config.js";

beforeEach(resetLimits);

test("RATE_LIMIT_PER_HOUR: bad values fall back to the default (10)", () => {
  for (const v of [undefined, "", "abc", "0", "-1", "101", "1.5", "1e3"]) {
    assert.equal(settings({ RATE_LIMIT_PER_HOUR: v }).ratePerHour, 10, `value ${v}`);
  }
  assert.equal(settings({ RATE_LIMIT_PER_HOUR: " 1 " }).ratePerHour, 1);
  assert.equal(settings({ RATE_LIMIT_PER_HOUR: "100" }).ratePerHour, 100);
  assert.equal(settings({ GLOBAL_LIMIT_PER_HOUR: "abc" }).globalPerHour, 60);
  assert.equal(intEnv("5", 9, 1, 10), 5);
});

test("per-IP limit: the 11th request in an hour is refused; resets after an hour", () => {
  const cfg = { ratePerHour: 10, globalPerHour: 1000 };
  const t0 = 1_000_000;
  for (let i = 0; i < 10; i++) assert.equal(checkRate("1.1.1.1", cfg, t0 + i).ok, true);
  assert.deepEqual(checkRate("1.1.1.1", cfg, t0 + 10), { ok: false, scope: "ip" });
  assert.equal(checkRate("2.2.2.2", cfg, t0 + 11).ok, true, "other IPs are not affected");
  assert.equal(checkRate("1.1.1.1", cfg, t0 + 60 * 60 * 1000 + 10).ok, true);
});

test("global limit applies across IPs", () => {
  const cfg = { ratePerHour: 100, globalPerHour: 3 };
  assert.equal(checkRate("a", cfg, 1).ok, true);
  assert.equal(checkRate("b", cfg, 2).ok, true);
  assert.equal(checkRate("c", cfg, 3).ok, true);
  assert.deepEqual(checkRate("d", cfg, 4), { ok: false, scope: "global" });
});

test("clientIp: Vercel headers in order; local uses the socket only", () => {
  const vercel = { VERCEL: "1" };
  assert.equal(clientIp({ "x-real-ip": "9.9.9.9", "x-forwarded-for": "1.1.1.1" }, "10.0.0.1", vercel), "9.9.9.9");
  assert.equal(clientIp({ "x-vercel-forwarded-for": "8.8.8.8, 10.0.0.2" }, "10.0.0.1", vercel), "8.8.8.8");
  assert.equal(clientIp({ "x-forwarded-for": "7.7.7.7, 10.0.0.2" }, "10.0.0.1", vercel), "7.7.7.7");
  assert.equal(clientIp({}, "10.0.0.1", vercel), "unknown");
  assert.equal(clientIp({ "x-real-ip": "x".repeat(100) }, "", vercel), "unknown");
  assert.equal(clientIp({ "x-forwarded-for": "6.6.6.6" }, "127.0.0.1", {}), "127.0.0.1", "local ignores spoofable headers");
});

test("old entries are swept when the map grows large", () => {
  const cfg = { ratePerHour: 10, globalPerHour: 100000 };
  for (let i = 0; i < 5001; i++) checkRate(`ip-${i}`, cfg, 1000 + i);
  const later = 1000 + 2 * 60 * 60 * 1000;
  assert.equal(checkRate("ip-0", cfg, later).ok, true, "an hour later the old count is gone");
});
