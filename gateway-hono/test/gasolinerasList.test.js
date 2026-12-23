import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { Hono } from "hono";
import { registerGasolinerasListRoute } from "../src/modules/gasolinerasList.js";

// Stub local que responde según el handler de cada test.
function startStub(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) });
    });
  });
}

function buildApp(gasolinerasService, timeoutMs) {
  const app = new Hono();
  registerGasolinerasListRoute(app, { gasolinerasService, timeoutMs });
  return app;
}

test("reenvía un JSON 200 del upstream", async () => {
  const stub = await startStub((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify([{ id: 1 }]));
  });
  try {
    const res = await buildApp(stub.url).request("/api/gasolineras?provincia=28");
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), [{ id: 1 }]);
  } finally {
    await stub.close();
  }
});

test("reenvía el status de error del upstream en vez de responder 200", async () => {
  const stub = await startStub((req, res) => {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ detail: "boom interno" }));
  });
  try {
    const res = await buildApp(stub.url).request("/api/gasolineras");
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { detail: "boom interno" });
  } finally {
    await stub.close();
  }
});

test("un cuerpo no JSON de error se devuelve con el status del upstream y sin su contenido", async () => {
  const stub = await startStub((req, res) => {
    res.writeHead(404, { "content-type": "text/html" });
    res.end("<html>Not Found en http://gasolineras.internal</html>");
  });
  try {
    const res = await buildApp(stub.url).request("/api/gasolineras");
    assert.equal(res.status, 404);
    const body = await res.text();
    assert.equal(body.includes("internal"), false);
    assert.equal(JSON.parse(body).error, "Respuesta no válida del servicio de gasolineras");
  } finally {
    await stub.close();
  }
});

test("un 200 con cuerpo no JSON se convierte en 502", async () => {
  const stub = await startStub((req, res) => {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok but not json");
  });
  try {
    const res = await buildApp(stub.url).request("/api/gasolineras");
    assert.equal(res.status, 502);
  } finally {
    await stub.close();
  }
});

test("un upstream colgado responde 504 con error genérico", { timeout: 5000 }, async () => {
  const stub = await startStub(() => {});
  try {
    const res = await buildApp(stub.url, 50).request("/api/gasolineras");
    assert.equal(res.status, 504);
    const body = await res.text();
    assert.equal(body.includes("127.0.0.1"), false);
    assert.equal(JSON.parse(body).error, "El servicio no respondió a tiempo");
  } finally {
    await stub.close();
  }
});

test("un upstream caído responde 503 sin revelar la URL interna", { timeout: 5000 }, async () => {
  const res = await buildApp("http://127.0.0.1:1").request("/api/gasolineras");
  assert.equal(res.status, 503);
  const body = await res.text();
  assert.equal(body.includes("127.0.0.1"), false);
  assert.equal(JSON.parse(body).error, "Error al obtener gasolineras");
});
