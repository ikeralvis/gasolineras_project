import test from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { createRateLimiter, rateLimitMiddleware } from "../src/modules/rateLimit.js";

function buildApp(options) {
  const app = new Hono();
  app.use("*", rateLimitMiddleware(options));
  app.get("/api/gasolineras", (c) => c.json([]));
  app.get("/api/usuarios/health", (c) => c.json({ ok: true }));
  return app;
}

test("tras el límite responde 429 con Retry-After", async () => {
  const app = buildApp({ limit: 3, windowMs: 60_000 });
  const headers = { "CF-Connecting-IP": "203.0.113.7" };
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await app.request("/api/gasolineras", { headers })).status, 200);
  }
  const blocked = await app.request("/api/gasolineras", { headers });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
});

test("el límite es por IP: CF-Connecting-IP tiene prioridad sobre X-Forwarded-For", async () => {
  const app = buildApp({ limit: 1, windowMs: 60_000 });
  assert.equal((await app.request("/api/gasolineras", { headers: { "CF-Connecting-IP": "1.1.1.1", "X-Forwarded-For": "9.9.9.9" } })).status, 200);
  assert.equal((await app.request("/api/gasolineras", { headers: { "CF-Connecting-IP": "2.2.2.2", "X-Forwarded-For": "9.9.9.9" } })).status, 200);
  assert.equal((await app.request("/api/gasolineras", { headers: { "CF-Connecting-IP": "1.1.1.1" } })).status, 429);
});

test("sin CF-Connecting-IP se usa el último salto de X-Forwarded-For", async () => {
  const app = buildApp({ limit: 1, windowMs: 60_000 });
  assert.equal((await app.request("/api/gasolineras", { headers: { "X-Forwarded-For": "spoof, 5.5.5.5" } })).status, 200);
  assert.equal((await app.request("/api/gasolineras", { headers: { "X-Forwarded-For": "other, 5.5.5.5" } })).status, 429);
});

test("las rutas fuera del alcance (usuarios) no se limitan", async () => {
  const app = buildApp({ limit: 1, windowMs: 60_000 });
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await app.request("/api/usuarios/health")).status, 200);
  }
});

test("los callers internos con secreto válido no cuentan", async () => {
  const app = buildApp({ limit: 1, windowMs: 60_000, isTrusted: (c) => c.req.header("X-Internal-Secret") === "s3cret" });
  const headers = { "X-Internal-Secret": "s3cret", "CF-Connecting-IP": "4.4.4.4" };
  for (let i = 0; i < 4; i += 1) {
    assert.equal((await app.request("/api/gasolineras", { headers })).status, 200);
  }
});

test("la ventana se reinicia al pasar el tiempo", async () => {
  let t = 0;
  const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
  assert.equal(limiter.consume("a").allowed, true);
  assert.equal(limiter.consume("a").allowed, false);
  t = 1000;
  assert.equal(limiter.consume("a").allowed, true);
});

test("la memoria está acotada aunque lleguen muchas IP distintas", () => {
  const limiter = createRateLimiter({ limit: 10, windowMs: 60_000, maxKeys: 50 });
  for (let i = 0; i < 1000; i += 1) limiter.consume(`ip-${i}`);
  assert.ok(limiter.size() <= 50);
});
