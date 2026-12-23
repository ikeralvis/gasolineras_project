import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { fetchWithCloudRunAuth, upstreamTimeoutMs } from "../src/modules/cloudRunAuthFetch.js";

// Stub que nunca responde: simula un upstream colgado.
function startHangingStub() {
  const server = http.createServer(() => {});
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) });
    });
  });
}

test("timeout por defecto según la ruta upstream", () => {
  assert.equal(upstreamTimeoutMs("http://svc/gasolineras/12345"), 15_000);
  assert.equal(upstreamTimeoutMs("http://svc/prediction/x"), 15_000);
  assert.equal(upstreamTimeoutMs("http://svc/routing/directions"), 60_000);
  assert.equal(upstreamTimeoutMs("http://svc/recomendacion/x"), 60_000);
  assert.equal(upstreamTimeoutMs("http://svc/voice/x"), 60_000);
  assert.equal(upstreamTimeoutMs("http://svc/gasolineras/sync"), 300_000);
  assert.equal(upstreamTimeoutMs("http://svc/gasolineras/daily-sync-export"), 300_000);
  assert.equal(upstreamTimeoutMs("http://svc/gasolineras/export-raw-parquet"), 300_000);
});

test("un upstream colgado aborta con TimeoutError al agotar timeoutMs", { timeout: 5000 }, async () => {
  const stub = await startHangingStub();
  try {
    await assert.rejects(
      fetchWithCloudRunAuth(`${stub.url}/gasolineras`, { timeoutMs: 50 }),
      (error) => error.name === "TimeoutError",
    );
  } finally {
    await stub.close();
  }
});

test("respeta la señal del llamador", { timeout: 5000 }, async () => {
  const stub = await startHangingStub();
  try {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 30);
    await assert.rejects(
      fetchWithCloudRunAuth(`${stub.url}/gasolineras`, { signal: controller.signal }),
      (error) => error.name === "AbortError",
    );
  } finally {
    await stub.close();
  }
});
