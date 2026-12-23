import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { Hono } from "hono";
import { registerGasolinerasListRoute } from "../src/modules/gasolinerasList.js";
import { gasolinerasCacheControl } from "../src/modules/upstreamResponse.js";

function startStub(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) });
    });
  });
}

function buildApp(gasolinerasService) {
  const app = new Hono();
  registerGasolinerasListRoute(app, { gasolinerasService });
  return app;
}

const PRICE_CC = "public, max-age=60, stale-while-revalidate=300";

test("el cuerpo JSON del upstream llega byte a byte (sin reserializar) con su content-type", async () => {
  const raw = '{"b": 1,  "a":[ 2 ]}';
  const stub = await startStub((req, res) => {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(raw);
  });
  try {
    const res = await buildApp(stub.url).request("/api/gasolineras");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "application/json; charset=utf-8");
    assert.equal(await res.text(), raw);
  } finally {
    await stub.close();
  }
});

test("no copia content-length ni content-encoding del upstream", async () => {
  const body = '{"ok":true}';
  const stub = await startStub((req, res) => {
    res.writeHead(200, { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)), "content-encoding": "identity" });
    res.end(body);
  });
  try {
    const res = await buildApp(stub.url).request("/api/gasolineras");
    assert.equal(res.headers.get("content-length"), null);
    assert.equal(res.headers.get("content-encoding"), null);
    assert.deepEqual(await res.json(), { ok: true });
  } finally {
    await stub.close();
  }
});

test("Cache-Control de precios en un GET público exitoso del listado", async () => {
  const stub = await startStub((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end("[]");
  });
  try {
    const res = await buildApp(stub.url).request("/api/gasolineras?provincia=28");
    assert.equal(res.headers.get("cache-control"), PRICE_CC);
  } finally {
    await stub.close();
  }
});

test("sin Cache-Control en errores ni en peticiones autenticadas", async () => {
  const stub = await startStub((req, res) => {
    res.writeHead(500, { "content-type": "application/json" });
    res.end('{"detail":"x"}');
  });
  try {
    const res = await buildApp(stub.url).request("/api/gasolineras");
    assert.equal(res.headers.get("cache-control"), null);
  } finally {
    await stub.close();
  }
  const ok = await startStub((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end("[]");
  });
  try {
    const res = await buildApp(ok.url).request("/api/gasolineras", { headers: { Authorization: "Bearer x" } });
    assert.equal(res.headers.get("cache-control"), null);
    const cookied = await buildApp(ok.url).request("/api/gasolineras", { headers: { Cookie: "a=1; authToken=x" } });
    assert.equal(cookied.headers.get("cache-control"), null);
  } finally {
    await ok.close();
  }
});

test("política de caché por ruta de gasolineras", () => {
  assert.equal(gasolinerasCacheControl(""), PRICE_CC);
  assert.equal(gasolinerasCacheControl("/count"), PRICE_CC);
  assert.equal(gasolinerasCacheControl("/12345"), PRICE_CC);
  assert.equal(gasolinerasCacheControl("/12345/historial"), PRICE_CC);
  assert.equal(gasolinerasCacheControl("/snapshot"), "public, max-age=60");
  assert.equal(gasolinerasCacheControl("/estadisticas"), undefined);
  assert.equal(gasolinerasCacheControl("/cerca"), undefined);
});
