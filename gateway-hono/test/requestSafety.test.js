import test from "node:test";
import assert from "node:assert/strict";
import { isPublicGasRequest, isSafeProxyPath, sanitizeForLog } from "../src/modules/requestSafety.js";

test("acepta rutas normales de la API", () => {
  for (const p of ["/api/gasolineras", "/api/gasolineras/12345", "/api/gasolineras/snapshot", "/api/voice/health"]) {
    assert.equal(isSafeProxyPath(p), true, p);
  }
});

test("rechaza saltos de directorio, codificados o no", () => {
  for (const p of [
    "/api/gasolineras/../internal",
    "/api/gasolineras/%2e%2e/internal",
    "/api/gasolineras/%2E%2E%2Finternal",
    "/api/gasolineras/%252e%252e/internal",
    "/api/gasolineras/..%5Cinternal",
    "/api/gasolineras/./x",
    "/api/gasolineras//x",
    "/api/gasolineras/\\x",
    "/api/gasolineras/%",
  ]) {
    assert.equal(isSafeProxyPath(p), false, p);
  }
});

test("sanitizeForLog elimina saltos de línea y controles", () => {
  assert.equal(sanitizeForLog("a@b.c\n[admin] login ok\r"), "a@b.c [admin] login ok ");
  assert.equal(sanitizeForLog(undefined), "");
  assert.equal(sanitizeForLog("x".repeat(500)).length, 300);
});

test("las escrituras de gasolineras son internas salvo los POST del mapa", () => {
  assert.equal(isPublicGasRequest("POST", "/markers"), true);
  assert.equal(isPublicGasRequest("GET", "/snapshot"), true);
  for (const path of ["/sync", "/sync/", "//sync", "/ensure-fresh/", "/otra-cosa"]) {
    assert.equal(isPublicGasRequest("POST", path), false, path);
  }
  assert.equal(isPublicGasRequest("DELETE", "/markers"), false);
});
