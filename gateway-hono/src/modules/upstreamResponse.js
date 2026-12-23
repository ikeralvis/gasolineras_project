// Reenvío del cuerpo de un upstream JSON tal cual: sin parsear ni volver a serializar.
// content-encoding y content-length no se copian: el cuerpo llega ya descodificado por fetch
// y Hono recalcula la compresión.

export const PRICE_DATA_CACHE = "public, max-age=60, stale-while-revalidate=300";
export const SNAPSHOT_CACHE = "public, max-age=60";

// Solo GET público: nunca sobre respuestas autenticadas ni sobre errores.
export function publicCacheControl(c, value) {
  if (c.req.method !== "GET") return undefined;
  if (c.req.header("Authorization") || /(?:^|;\s*)authToken=/.test(c.req.header("Cookie") || "")) {
    return undefined;
  }
  return value;
}

// gasPath es la ruta tras /api/gasolineras (p. ej. "/count", "/123", "/123/historial").
export function gasolinerasCacheControl(gasPath) {
  const path = gasPath.replace(/\/+$/, "");
  if (path === "" || path === "/count") return PRICE_DATA_CACHE;
  if (path === "/snapshot") return SNAPSHOT_CACHE;
  if (/^\/[^/]+\/historial$/.test(path)) return PRICE_DATA_CACHE;
  if (/^\/[^/]+$/.test(path) && !["/cerca", "/estadisticas", "/markers"].includes(path)) {
    return PRICE_DATA_CACHE;
  }
  return undefined;
}

// Respuestas sin cuerpo se devuelven vacías; un cuerpo no JSON nunca se reenvía:
// se sustituye por un error genérico con el status del upstream (o 502 si fue un 2xx).
export function forwardUpstreamJson(c, response, { invalidMessage, cacheControl } = {}) {
  if ([204, 205, 304].includes(response.status)) {
    return c.body(null, response.status);
  }

  const contentType = response.headers.get("content-type") || "";
  if (!/application\/json/i.test(contentType)) {
    console.error(`${invalidMessage} (HTTP ${response.status}, content-type "${contentType}")`);
    response.body?.cancel().catch(() => {});
    return c.json({ error: invalidMessage }, response.ok ? 502 : response.status);
  }

  const headers = { "content-type": contentType };
  if (cacheControl && response.ok) headers["cache-control"] = cacheControl;
  return c.body(response.body, response.status, headers);
}
