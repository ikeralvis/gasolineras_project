import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { setupOpenApiModule } from "./modules/openapi.js";
import { registerHealthRoute } from "./modules/health.js";
import { registerUsuariosRoutes } from "./modules/proxyUsuarios.js";
import { fetchWithCloudRunAuth, getCloudRunIdTokenForUrl } from "./modules/cloudRunAuthFetch.js";
import { WebSocketServer, WebSocket } from "ws";
import { isSafeProxyPath, sanitizeForLog } from "./modules/requestSafety.js";

// ========================================
// 🔧 CONFIGURACIÓN
// ========================================
const PORT = process.env.PORT || 8080;
const USUARIOS_SERVICE = normalizeServiceBaseUrl(process.env.USUARIOS_SERVICE_URL || "http://usuarios:3001");
const GASOLINERAS_SERVICE = normalizeServiceBaseUrl(process.env.GASOLINERAS_SERVICE_URL || "http://gasolineras:8000");
const RECOMENDACION_SERVICE = normalizeServiceBaseUrl(process.env.RECOMENDACION_SERVICE_URL || "http://recomendacion:8001");
const VOICE_ASSISTANT_SERVICE = normalizeServiceBaseUrl(process.env.VOICE_ASSISTANT_SERVICE_URL || "http://voice-assistant:8090");
const PREDICTION_SERVICE = normalizeServiceBaseUrl(process.env.PREDICTION_SERVICE_URL || "");
const GEOCODING_BASE_URL = process.env.GEOCODING_BASE_URL || "https://nominatim.openstreetmap.org";
const GEOCODING_USER_AGENT = process.env.GEOCODING_USER_AGENT || "TankGo/1.0 (geocoding proxy)";

function normalizeOriginUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }

  try {
    return new URL(raw).origin;
  } catch {
    return raw.replace(/\/+$/, "");
  }
}

function normalizeServiceBaseUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function normalizeWsCloseCode(rawCode) {
  const code = Number(rawCode);
  if (!Number.isInteger(code)) {
    return 1000;
  }

  const isValidStandardCode = code >= 1000 && code <= 1014 && ![1004, 1005, 1006].includes(code);
  const isValidAppCode = code >= 3000 && code <= 4999;
  return isValidStandardCode || isValidAppCode ? code : 1000;
}

function normalizeWsCloseReason(rawReason) {
  let reasonText = "";

  if (typeof rawReason === "string") {
    reasonText = rawReason;
  } else if (Buffer.isBuffer(rawReason)) {
    reasonText = rawReason.toString("utf8");
  } else {
    reasonText = String(rawReason || "");
  }

  // RFC6455 limits close reason payload to 123 bytes.
  return reasonText.slice(0, 123);
}

const FRONTEND_URL = normalizeOriginUrl(process.env.FRONTEND_URL || "http://localhost:5173");
const GATEWAY_PUBLIC_URL = process.env.GATEWAY_PUBLIC_URL || "";
const FRONTEND_URLS = (process.env.FRONTEND_URLS || "")
  .split(",")
  .map((o) => normalizeOriginUrl(o))
  .filter(Boolean);
const VOICE_WS_ALLOWED_ORIGINS = (process.env.VOICE_WS_ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => normalizeOriginUrl(o))
  .filter(Boolean);
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const HAS_EXPLICIT_VOICE_SERVICE_URL = Boolean(String(process.env.VOICE_ASSISTANT_SERVICE_URL || "").trim());
const OPENAPI_TIMEOUT_MS = Number(process.env.OPENAPI_TIMEOUT_MS || 12000);
const OPENAPI_RETRY_MS = Number(process.env.OPENAPI_RETRY_MS || 10000);
const OPENAPI_REFRESH_MS = Number(process.env.OPENAPI_REFRESH_MS || 300000);
const HEALTH_TIMEOUT_MS = Number(process.env.HEALTH_TIMEOUT_MS || 12000);
const GASOLINERAS_AUTO_ENSURE_FRESH_ENABLED = (process.env.GASOLINERAS_AUTO_ENSURE_FRESH_ENABLED || "true").toLowerCase() === "true";
const GASOLINERAS_AUTO_ENSURE_INTERVAL_MINUTES = Number(process.env.GASOLINERAS_AUTO_ENSURE_INTERVAL_MINUTES || 60);
const GASOLINERAS_STARTUP_ENSURE_FRESH = (process.env.GASOLINERAS_STARTUP_ENSURE_FRESH || "true").toLowerCase() === "true";
const VOICE_WS_PROXY_PATH = "/api/voice/ws";
const VOICE_WS_UPSTREAM_PATH = "/ws/voice";
const VOICE_WS_CONNECT_TIMEOUT_MS = Number(process.env.VOICE_WS_CONNECT_TIMEOUT_MS || 20000);
const VOICE_WS_MAX_BUFFERED_MESSAGES = Number(process.env.VOICE_WS_MAX_BUFFERED_MESSAGES || 50);

const SERVICE_REGISTRY = {
  usuarios: {
    url: USUARIOS_SERVICE,
    openapiPath: "/openapi.json",
    healthPaths: ["/health", "/ready", "/live"],
  },
  gasolineras: {
    url: GASOLINERAS_SERVICE,
    openapiPath: "/openapi.json",
    healthPaths: ["/health", "/"],
  },
  recomendacion: {
    url: RECOMENDACION_SERVICE,
    openapiPath: "/openapi.json",
    healthPaths: ["/health", "/"],
  },
  voice_assistant: {
    url: VOICE_ASSISTANT_SERVICE,
    openapiPath: "/openapi.json",
    healthPaths: ["/health"],
    optional: true,
  },
  prediction: {
    url: PREDICTION_SERVICE,
    openapiPath: "/openapi.json",
    healthPaths: ["/health", "/"],
    optional: true,
  },
};

// Google OAuth config
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;

// 🔐 Secret compartido para comunicación interna entre servicios
const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET;
if (!INTERNAL_API_SECRET) {
  console.warn("⚠️  WARNING: INTERNAL_API_SECRET no configurado. Usando valor por defecto (inseguro en producción)");
}
const INTERNAL_SECRET = INTERNAL_API_SECRET || "dev-internal-secret-change-in-production";

if (IS_PRODUCTION && !HAS_EXPLICIT_VOICE_SERVICE_URL) {
  console.warn("⚠️  WARNING: VOICE_ASSISTANT_SERVICE_URL no configurado en producción; el bridge WS /api/voice/ws puede fallar en Cloud Run.");
}

// Configuración de cookies
// Cuando el gateway esté en api.tankgo.dev y el frontend en tankgo.dev,
// ambos comparten el mismo eTLD+1 → las cookies son "first-party" para Safari.
// Configura COOKIE_DOMAIN=.tankgo.dev en las variables de entorno de producción.
const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN || undefined;
const COOKIE_CONFIG = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: IS_PRODUCTION ? "None" : "Lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60, // 7 días en segundos
  ...(COOKIE_DOMAIN ? { domain: COOKIE_DOMAIN } : {}),
};

function getAuthTokenFromRequest(c) {
  const authHeader = c.req.header("Authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice("Bearer ".length);
  }
  return getCookie(c, "authToken") || null;
}

function getCookieValue(cookieHeader, name) {
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return null;
  }

  const token = `${name}=`;
  for (const segment of cookieHeader.split(";")) {
    const trimmed = segment.trim();
    if (trimmed.startsWith(token)) {
      return decodeURIComponent(trimmed.slice(token.length));
    }
  }

  return null;
}

function getAuthTokenFromUpgradeRequest(req) {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice("Bearer ".length).trim();
  }

  const fromCookie = getCookieValue(req.headers?.cookie, "authToken");
  return fromCookie || null;
}

function getUpgradeRequestOrigin(req) {
  const protocolHeader = req.headers?.["x-forwarded-proto"];
  const hostHeader = req.headers?.host;

  const protocol = typeof protocolHeader === "string" && protocolHeader.trim()
    ? protocolHeader.split(",")[0].trim()
    : "https";

  if (typeof hostHeader !== "string" || !hostHeader.trim()) {
    return "";
  }

  return normalizeOriginUrl(`${protocol}://${hostHeader}`);
}

function isAllowedVoiceWsOrigin(req) {
  const rawOrigin = typeof req.headers.origin === "string" ? req.headers.origin : "";
  if (!rawOrigin) {
    return true;
  }

  const normalizedOrigin = normalizeOriginUrl(rawOrigin);
  const gatewayPublicOrigin = normalizeOriginUrl(GATEWAY_PUBLIC_URL);
  const requestOrigin = getUpgradeRequestOrigin(req);
  const allowedOrigins = new Set([
    FRONTEND_URL,
    ...FRONTEND_URLS,
    ...VOICE_WS_ALLOWED_ORIGINS,
    gatewayPublicOrigin,
    requestOrigin,
  ].filter(Boolean));

  if (!IS_PRODUCTION) {
    ["http://localhost:5173", "http://localhost:80", "http://localhost"].forEach((url) => {
      allowedOrigins.add(url);
    });
  }

  return allowedOrigins.has(normalizedOrigin);
}

function buildVoiceUpstreamWsUrl(pathname, search) {
  const upstream = new URL(VOICE_ASSISTANT_SERVICE);
  upstream.protocol = upstream.protocol === "https:" ? "wss:" : "ws:";
  upstream.pathname = pathname;
  upstream.search = search || "";
  upstream.hash = "";
  return upstream.toString();
}

async function buildVoiceUpstreamWsHeaders(req) {
  const headers = {};
  const idToken = await getCloudRunIdTokenForUrl(VOICE_ASSISTANT_SERVICE);
  if (idToken) {
    headers["X-Serverless-Authorization"] = `Bearer ${idToken}`;
    headers.Authorization = `Bearer ${idToken}`;
  }

  const userToken = getAuthTokenFromUpgradeRequest(req);
  if (userToken) {
    headers["X-User-Authorization"] = `Bearer ${userToken}`;
  }

  const forwardedFor = req.headers?.["x-forwarded-for"];
  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    headers["X-Forwarded-For"] = forwardedFor;
  }

  if (typeof req.headers?.["user-agent"] === "string") {
    headers["User-Agent"] = req.headers["user-agent"];
  }

  return headers;
}

// ========================================
// 🚀 APLICACIÓN HONO
// ========================================
const app = new Hono();

const geocodingCache = new Map();

function cacheGet(key) {
  const entry = geocodingCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    geocodingCache.delete(key);
    return null;
  }
  return entry.data;
}

function cacheSet(key, data, ttlMs = 5 * 60 * 1000) {
  geocodingCache.set(key, {
    data,
    expiresAt: Date.now() + ttlMs,
  });
}

async function fetchGeocodingJson(url) {
  const cached = cacheGet(url);
  if (cached) return cached;

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": GEOCODING_USER_AGENT,
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`Geocoding HTTP ${response.status}: ${detail}`);
  }

  const data = await response.json();
  cacheSet(url, data);
  return data;
}

const openApiModule = setupOpenApiModule(app, {
  serviceRegistry: SERVICE_REGISTRY,
  openapiTimeoutMs: OPENAPI_TIMEOUT_MS,
  openapiRetryMs: OPENAPI_RETRY_MS,
  openapiRefreshMs: OPENAPI_REFRESH_MS,
});

await openApiModule.refreshAggregatedSpecs("startup");

// ========================================
// 🛡️ MIDDLEWARES GLOBALES
// ========================================
app.use("*", logger());
app.use(
  "*",
  cors({
    origin: (origin) => {
      if (!origin) {
        return FRONTEND_URL;
      }

      const normalizedOrigin = normalizeOriginUrl(origin);

      // CORS por configuración: cloud mediante FRONTEND_URL/FRONTEND_URLS.
      // Incluye también VOICE_WS_ALLOWED_ORIGINS para evitar desalineación entre
      // el bridge WS y el fallback HTTP de voz.
      const allowedOrigins = new Set([
        FRONTEND_URL,
        ...FRONTEND_URLS,
        ...VOICE_WS_ALLOWED_ORIGINS,
      ].filter(Boolean));
      if (!IS_PRODUCTION) {
        ["http://localhost:5173", "http://localhost:80", "http://localhost"].forEach((url) => {
          allowedOrigins.add(url);
        });
      }

      if (allowedOrigins.has(normalizedOrigin)) {
        return normalizedOrigin;
      }

      console.warn("[cors] blocked origin", {
        origin: normalizedOrigin,
        allowedOrigins: Array.from(allowedOrigins),
      });
      return null;
    },
    allowMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true, // ⬅️ Importante para cookies
  })
);

// Headers adicionales para permitir popups de Google OAuth y endurecer las respuestas
app.use("*", async (c, next) => {
  await next();
  // Permitir popups de Google Sign-In
  c.res.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  // La API solo devuelve JSON (y la documentación en /docs): nada de esto necesita
  // incrustarse en otro sitio ni adivinar el tipo de contenido.
  c.res.headers.set('X-Content-Type-Options', 'nosniff');
  c.res.headers.set('X-Frame-Options', 'DENY');
  c.res.headers.set('Referrer-Policy', 'no-referrer');
  c.res.headers.set('Strict-Transport-Security', 'max-age=31536000');
});

// Las rutas /api/* se reenvían a servicios internos concatenándolas a su URL: se descartan
// las que intenten salir del prefijo (.., barras dobles, codificaciones de lo anterior).
app.use("*", async (c, next) => {
  if (!isSafeProxyPath(new URL(c.req.url).pathname)) {
    return c.json({ error: "Ruta no válida" }, 400);
  }
  await next();
});

app.get("/", (c) => {
  const requestUrl = new URL(c.req.url);
  const baseUrl = GATEWAY_PUBLIC_URL || requestUrl.origin;

  return c.json({
    message: "🚀 API Gateway - Gasolineras",
    version: "1.0.0",
    documentation: `${baseUrl}/docs`,
    endpoints: {
      health: "/health",
      usuarios: "/api/usuarios/*",
      gasolineras: "/api/gasolineras/*",
      recomendaciones: "/api/recomendacion/* o /api/recomendaciones/*",
      routing: "/api/routing/directions y /api/routing/matrix",
      geocoding: "/api/geocoding/search y /api/geocoding/reverse",
      evCharging: "/api/charging/*",
      prediction: "/api/prediction/*",
    },
  });
});

// ========================================
// 🌍 GEOCODING PROXY: NOMINATIM
// ========================================
app.get("/api/geocoding/search", async (c) => {
  try {
    const query = (c.req.query("q") || "").trim();
    if (query.length < 2) {
      return c.json([]);
    }

    const limit = Number(c.req.query("limit") || "5");
    const countrycodes = (c.req.query("countrycodes") || "es").trim();

    const url = new URL(`${GEOCODING_BASE_URL}/search`);
    url.searchParams.set("q", query);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", String(Math.min(Math.max(limit, 1), 8)));
    if (countrycodes) {
      url.searchParams.set("countrycodes", countrycodes);
    }

    const data = await fetchGeocodingJson(url.toString());
    return c.json(Array.isArray(data) ? data : []);
  } catch (error) {
    console.error("Error geocoding search:", error);
    return c.json(
      {
        error: "Geocoding search failed",
        message: error.message,
      },
      503
    );
  }
});

app.get("/api/geocoding/reverse", async (c) => {
  try {
    const lat = c.req.query("lat");
    const lon = c.req.query("lon");
    if (!lat || !lon) {
      return c.json({ error: "lat and lon are required" }, 400);
    }

    const url = new URL(`${GEOCODING_BASE_URL}/reverse`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("lat", lat);
    url.searchParams.set("lon", lon);

    const data = await fetchGeocodingJson(url.toString());
    return c.json(data || {});
  } catch (error) {
    console.error("Error geocoding reverse:", error);
    return c.json(
      {
        error: "Geocoding reverse failed",
        message: error.message,
      },
      503
    );
  }
});

registerHealthRoute(app, {
  serviceRegistry: SERVICE_REGISTRY,
  healthTimeoutMs: HEALTH_TIMEOUT_MS,
});

// ========================================
// 🔐 GOOGLE OAUTH (manejado por Gateway)
// ========================================

// POST /api/auth/google/verify - Verificar ID Token de Google (para @react-oauth/google)
// Este es el ÚNICO endpoint necesario para OAuth con el nuevo flujo
app.post("/api/auth/google/verify", async (c) => {
  try {
    const { credential } = await c.req.json();

    if (!credential) {
      return c.json({ error: "No se recibió credencial de Google" }, 400);
    }

    console.log("🔐 Verificando ID Token de Google...");

    // Verificar el ID token con Google
    if (typeof credential !== "string" || credential.length > 4096) {
      return c.json({ error: "Credencial de Google inválida" }, 400);
    }
    const verifyResponse = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );

    if (!verifyResponse.ok) {
      console.error("Token de Google inválido");
      return c.json({ error: "Token de Google inválido" }, 401);
    }

    const googleUser = await verifyResponse.json();

    // Validar que el token sea para nuestra app
    if (googleUser.aud !== GOOGLE_CLIENT_ID) {
      console.error("Token no válido para esta aplicación");
      return c.json({ error: "Token no válido para esta aplicación" }, 401);
    }

    // Solo se acepta un correo que Google haya verificado (si no, cualquiera podría reclamar el de otro).
    if (String(googleUser.email_verified) !== "true" || !googleUser.email) {
      return c.json({ error: "El correo de Google no está verificado" }, 401);
    }

    console.log(`✅ Usuario de Google verificado: ${sanitizeForLog(googleUser.email)}`);

    // Llamar al usuarios-service para crear/obtener usuario y generar JWT
    // 🔐 Usando secret interno para proteger endpoint
    const internalResponse = await fetchWithCloudRunAuth(`${USUARIOS_SERVICE}/api/usuarios/google/internal`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "X-Internal-Secret": INTERNAL_SECRET
      },
      body: JSON.stringify({
        google_id: googleUser.sub,
        email: googleUser.email,
        name: googleUser.name || googleUser.email.split("@")[0]
      })
    });

    if (!internalResponse.ok) {
      const errorData = await internalResponse.json();
      console.error("Error del usuarios-service:", sanitizeForLog(JSON.stringify(errorData)));
      return c.json({ error: "Error al procesar usuario" }, 500);
    }

    const { token } = await internalResponse.json();
    console.log(`✅ JWT generado para ${sanitizeForLog(googleUser.email)}`);

    // 🍪 Establecer token en cookie httpOnly (más seguro que localStorage)
    setCookie(c, 'authToken', token, {
      httpOnly: COOKIE_CONFIG.httpOnly,
      secure: COOKIE_CONFIG.secure,
      sameSite: COOKIE_CONFIG.sameSite,
      path: COOKIE_CONFIG.path,
      maxAge: COOKIE_CONFIG.maxAge,
    });
    
    // También devolver token en body para compatibilidad con frontend actual
    return c.json({ token, cookieSet: true });

  } catch (err) {
    console.error("Error verificando token de Google:", err);
    return c.json({ error: "Error del servidor" }, 500);
  }
});

// POST /api/auth/logout - Limpiar cookie de sesión
app.post('/api/auth/logout', (c) => {
  deleteCookie(c, 'authToken', {
    path: COOKIE_CONFIG.path,
    secure: COOKIE_CONFIG.secure,
    sameSite: COOKIE_CONFIG.sameSite,
  });
  return c.json({ ok: true });
});

registerUsuariosRoutes(app, {
  usuariosService: USUARIOS_SERVICE,
  healthTimeoutMs: HEALTH_TIMEOUT_MS,
  cookieConfig: COOKIE_CONFIG,
  getAuthTokenFromRequest,
});

// ========================================
// 🧭 PROXY: ROUTING (recomendacion-service)
// ========================================
async function proxyRouting(c) {
  try {
    const path = c.req.path.replace("/api/routing", "/routing");
    const searchParams = new URL(c.req.url).searchParams;
    const queryString = searchParams.toString();
    const querySuffix = queryString ? `?${queryString}` : "";
    const url = `${RECOMENDACION_SERVICE}${path}${querySuffix}`;

    console.log(`🧭 Proxy routing: ${c.req.method} ${url}`);

    const headers = {};
    for (const [key, value] of c.req.raw.headers) {
      const lowerKey = key.toLowerCase();
      if (lowerKey !== "host" && lowerKey !== "accept-encoding") {
        headers[key] = value;
      }
    }

    const options = { method: c.req.method, headers };
    if (["POST", "PUT", "PATCH"].includes(c.req.method)) {
      options.body = await c.req.text();
    }

    const response = await fetchWithCloudRunAuth(url, options);
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await response.json();
      return c.json(data, response.status);
    }
    return c.text(await response.text(), response.status);
  } catch (error) {
    return c.json(
      {
        error: "routing-proxy-failed",
        message: error?.message || "No se pudo comunicar con el servicio de routing",
      },
      503,
    );
  }
}

app.post("/api/routing/directions", proxyRouting);
app.post("/api/routing/matrix", proxyRouting);

// ========================================
// 🔀 PROXY: MICROSERVICIO DE GASOLINERAS
// ========================================
app.all("/api/gasolineras/*", async (c) => {
  try {
    const gasPath = c.req.path.replace('/api/gasolineras', '');
    const internalGasPostPaths = new Set(['/sync', '/ensure-fresh', '/export-raw-parquet', '/daily-sync-export']);
    const isInternalMaintenanceCall = c.req.method === 'POST' && internalGasPostPaths.has(gasPath);

    // Proteger endpoint de sincronización para uso interno únicamente.
    if (isInternalMaintenanceCall) {
      const incomingSecret = c.req.header('X-Internal-Secret');
      if (incomingSecret !== INTERNAL_SECRET) {
        return c.json({ error: 'Forbidden' }, 403);
      }
    }

    const path = c.req.path.replace("/api/gasolineras", "/gasolineras");
    
    // Obtener query parameters correctamente
    const searchParams = new URL(c.req.url).searchParams;
    const queryString = searchParams.toString();
    
    const url = `${GASOLINERAS_SERVICE}${path}${queryString ? '?' + queryString : ''}`;
    
    console.log(`🔄 Proxy gasolineras: ${c.req.method} ${url}`);

    // Excluir host y accept-encoding para evitar problemas de compresión
    const headers = {};
    for (const [key, value] of c.req.raw.headers) {
      const lowerKey = key.toLowerCase();
      if (lowerKey !== "host" && lowerKey !== "accept-encoding") {
        headers[key] = value;
      }
    }

    // En llamadas internas sensibles, reenviar siempre el secreto interno del gateway.
    if (isInternalMaintenanceCall) {
      headers['X-Internal-Secret'] = INTERNAL_SECRET;
    }

    const options = {
      method: c.req.method,
      headers,
    };

    if (["POST", "PUT", "PATCH"].includes(c.req.method)) {
      options.body = await c.req.text();
    }

    const response = await fetchWithCloudRunAuth(url, options);
    const contentType = response.headers.get("content-type");

    if (contentType?.includes("application/json")) {
      const data = await response.json();
      return c.json(data, response.status);
    }

    const text = await response.text();
    return c.text(text, response.status);
  } catch (error) {
    console.error("Error en proxy de gasolineras:", error);
    return c.json(
      {
        error: "Error al comunicarse con el servicio de gasolineras",
        message: error.message,
      },
      503
    );
  }
});

// Ruta específica para obtener todas las gasolineras
app.get("/api/gasolineras", async (c) => {
  try {
    // Obtener query parameters
    const searchParams = new URL(c.req.url).searchParams;
    const queryString = searchParams.toString();
    
    const url = `${GASOLINERAS_SERVICE}/gasolineras${queryString ? '?' + queryString : ''}`;
    console.log(`🔄 Proxy gasolineras list: GET ${url}`);
    
    const response = await fetchWithCloudRunAuth(url);
    const data = await response.json();
    return c.json(data);
  } catch (error) {
    console.error("Error al obtener gasolineras:", error);
    return c.json(
      {
        error: "Error al obtener gasolineras",
        message: error.message,
      },
      503
    );
  }
});

// ========================================
// 🗺️  PROXY: MICROSERVICIO DE RECOMENDACIÓN
// ========================================
async function proxyRecomendacion(c, publicPrefix) {
  try {
    const path = c.req.path.replace(publicPrefix, "/recomendacion");
    const searchParams = new URL(c.req.url).searchParams;
    const queryString = searchParams.toString();
    const url = `${RECOMENDACION_SERVICE}${path}${queryString ? '?' + queryString : ''}`;

    console.log(`🔄 Proxy recomendacion: ${c.req.method} ${url}`);

    const headers = {};
    for (const [key, value] of c.req.raw.headers) {
      const lowerKey = key.toLowerCase();
      if (lowerKey !== "host" && lowerKey !== "accept-encoding") {
        headers[key] = value;
      }
    }

    const options = { method: c.req.method, headers };
    if (["POST", "PUT", "PATCH"].includes(c.req.method)) {
      options.body = await c.req.text();
    }

    const response = await fetchWithCloudRunAuth(url, options);
    const contentType = response.headers.get("content-type");

    if (contentType?.includes("application/json")) {
      const data = await response.json();
      return c.json(data, response.status);
    }
    return c.text(await response.text(), response.status);
  } catch (error) {
    console.error("Error en proxy de recomendacion:", error);
    return c.json(
      { error: "Error al comunicarse con el servicio de recomendación", message: error.message },
      503
    );
  }
}

app.all("/api/recomendacion", async (c) => proxyRecomendacion(c, "/api/recomendacion"));
app.all("/api/recomendacion/*", async (c) => proxyRecomendacion(c, "/api/recomendacion"));
app.all("/api/recomendaciones", async (c) => proxyRecomendacion(c, "/api/recomendaciones"));
app.all("/api/recomendaciones/*", async (c) => proxyRecomendacion(c, "/api/recomendaciones"));

// ========================================
// 🔮 PROXY: PREDICCIÓN (rutas servidas por gasolineras-service)
// ========================================
async function proxyPrediction(c) {
  // Las predicciones las escribe el Cloud Run Job (sin URL estable).
  // Los endpoints de lectura viven en gasolineras-service, que sí comparte la BD.
  const predictionBase = PREDICTION_SERVICE || GASOLINERAS_SERVICE;

  try {
    const path = c.req.path.replace("/api/prediction", "");
    const searchParams = new URL(c.req.url).searchParams;
    const queryString = searchParams.toString();
    const url = `${predictionBase}/api/prediction${path}${queryString ? "?" + queryString : ""}`;

    console.log(`🔮 Proxy prediction: ${c.req.method} ${url}`);

    const headers = {};
    for (const [key, value] of c.req.raw.headers) {
      const lowerKey = key.toLowerCase();
      if (lowerKey !== "host" && lowerKey !== "accept-encoding") {
        headers[key] = value;
      }
    }

    const options = { method: c.req.method, headers };
    if (["POST", "PUT", "PATCH"].includes(c.req.method)) {
      options.body = await c.req.text();
    }

    const response = await fetchWithCloudRunAuth(url, options);
    const contentType = response.headers.get("content-type");

    if (contentType?.includes("application/json")) {
      const data = await response.json();
      return c.json(data, response.status);
    }
    return c.text(await response.text(), response.status);
  } catch (error) {
    console.error("Error en proxy de prediction:", error);
    return c.json(
      { error: "Error al comunicarse con el servicio de predicción", message: error.message },
      503
    );
  }
}

app.all("/api/prediction", proxyPrediction);
app.all("/api/prediction/*", proxyPrediction);

// ========================================
// 🔋 PROXY: MICROSERVICIO EV CHARGING
// ========================================
async function proxyCharging(c) {
  try {
    const path = c.req.path.replace("/api/charging", "/api/charging");
    const searchParams = new URL(c.req.url).searchParams;
    const queryString = searchParams.toString();
    const url = `${GASOLINERAS_SERVICE}${path}${queryString ? '?' + queryString : ''}`;

    console.log(`🔋 Proxy EV integrado (gasolineras-service): ${c.req.method} ${url}`);

    const headers = {};
    for (const [key, value] of c.req.raw.headers) {
      const lowerKey = key.toLowerCase();
      if (lowerKey !== "host" && lowerKey !== "accept-encoding") {
        headers[key] = value;
      }
    }

    const options = { method: c.req.method, headers };
    if (["POST", "PUT", "PATCH"].includes(c.req.method)) {
      options.body = await c.req.text();
    }

    const response = await fetchWithCloudRunAuth(url, options);
    const contentType = response.headers.get("content-type");

    if (contentType?.includes("application/json")) {
      const data = await response.json();
      return c.json(data, response.status);
    }
    return c.text(await response.text(), response.status);
  } catch (error) {
    console.error("Error en proxy de ev-charging:", error);
    return c.json(
      { error: "Error al comunicarse con el servicio EV Charging", message: error.message },
      503
    );
  }
}

app.all("/api/charging", proxyCharging);
app.all("/api/charging/*", proxyCharging);

// ========================================
// 🗣️ PROXY: VOICE ASSISTANT SERVICE
// ========================================
async function proxyVoice(c) {
  try {
    const path = c.req.path === "/api/voice/health"
      ? "/health"
      : c.req.path.replace("/api/voice", "/voice");
    const searchParams = new URL(c.req.url).searchParams;
    const queryString = searchParams.toString();
    const querySuffix = queryString ? `?${queryString}` : "";
    const url = `${VOICE_ASSISTANT_SERVICE}${path}${querySuffix}`;

    console.log(`🗣️ Proxy voice: ${c.req.method} ${url}`);

    const headers = {};
    for (const [key, value] of c.req.raw.headers) {
      const lowerKey = key.toLowerCase();
      if (lowerKey !== "host" && lowerKey !== "accept-encoding" && lowerKey !== "origin") {
        headers[key] = value;
      }
    }

    const options = { method: c.req.method, headers };
    if (["POST", "PUT", "PATCH"].includes(c.req.method)) {
      options.body = await c.req.text();
    }

    const response = await fetchWithCloudRunAuth(url, options);
    const contentType = response.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const data = await response.json();
      return c.json(data, response.status);
    }

    return c.text(await response.text(), response.status);
  } catch (error) {
    console.error("Error en proxy de voice assistant:", error);
    return c.json(
      {
        error: "Error al comunicarse con el servicio de voz",
        message: error.message,
      },
      503
    );
  }
}

app.all("/api/voice", proxyVoice);
app.all("/api/voice/*", proxyVoice);

// ========================================
// ❌ MANEJO DE RUTAS NO ENCONTRADAS
// ========================================
app.notFound((c) => {
  return c.json(
    {
      error: "Ruta no encontrada",
      path: c.req.path,
      method: c.req.method,
      message: "La ruta solicitada no existe en el Gateway",
    },
    404
  );
});

// ========================================
// ⚠️ MANEJO DE ERRORES GLOBAL
// ========================================
app.onError((err, c) => {
  console.error("Error global:", err);
  return c.json(
    {
      error: "Error interno del servidor",
      message: err.message,
    },
    500
  );
});

async function ensureGasolinerasFresh(reason = "scheduler") {
  try {
    if (!GASOLINERAS_SERVICE) {
      return;
    }
    const response = await fetchWithCloudRunAuth(`${GASOLINERAS_SERVICE}/gasolineras/daily-sync-export`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Secret": INTERNAL_SECRET,
      },
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.warn(`⚠️ daily-sync-export falló (${reason}) status=${response.status}`);
      return;
    }

    const sync = payload?.sync || {};
    const exportInfo = payload?.export || {};

    if (payload.synced) {
      console.log(`✅ daily-sync-export ejecutó sincronización (${reason}):`, {
        total: sync.total,
        fecha_snapshot: sync.fecha_snapshot,
        parquet_uri: exportInfo.gcs_uri,
      });
    } else {
      console.log(`ℹ️ daily-sync-export no sincroniza (${reason}): snapshot vigente`, {
        parquet_uri: exportInfo.gcs_uri,
      });
    }
  } catch (error) {
    console.warn(`⚠️ Error ejecutando daily-sync-export (${reason}):`, error.message);
  }
}

// ========================================
// 🚀 INICIAR SERVIDOR
// ========================================
const server = serve({ fetch: app.fetch, port: PORT });

const voiceWsBridgeServer = new WebSocketServer({ noServer: true });

voiceWsBridgeServer.on("connection", (clientSocket, req, requestUrl) => {
  let upstreamSocket = null;
  const bufferedClientFrames = [];

  const closeClientWithError = (message) => {
    try {
      if (clientSocket.readyState === WebSocket.OPEN) {
        clientSocket.send(
          JSON.stringify({
            type: "response",
            ok: false,
            error: "voice-ws-bridge-error",
            message,
          })
        );
      }
    } catch {
      // Ignore send errors.
    }

    try {
      clientSocket.close(1011, "voice-ws-bridge-error");
    } catch {
      // Ignore close errors.
    }
  };

  const closeUpstream = () => {
    if (!upstreamSocket) {
      return;
    }

    try {
      if (upstreamSocket.readyState === WebSocket.OPEN || upstreamSocket.readyState === WebSocket.CONNECTING) {
        upstreamSocket.close();
      }
    } catch {
      // Ignore close errors.
    }
  };

  clientSocket.on("message", (raw) => {
    if (!upstreamSocket || upstreamSocket.readyState === WebSocket.CONNECTING) {
      if (bufferedClientFrames.length >= VOICE_WS_MAX_BUFFERED_MESSAGES) {
        closeClientWithError("voice-ws-buffer-overflow");
        closeUpstream();
        return;
      }
      bufferedClientFrames.push(raw);
      return;
    }

    if (upstreamSocket.readyState === WebSocket.OPEN) {
      upstreamSocket.send(raw);
    }
  });

  clientSocket.on("close", () => {
    closeUpstream();
  });

  clientSocket.on("error", () => {
    closeUpstream();
  });

  void (async () => {
    try {
      const upstreamUrl = buildVoiceUpstreamWsUrl(VOICE_WS_UPSTREAM_PATH, requestUrl?.search || "");
      const upstreamHeaders = await buildVoiceUpstreamWsHeaders(req);

      upstreamSocket = new WebSocket(upstreamUrl, {
        headers: upstreamHeaders,
        handshakeTimeout: VOICE_WS_CONNECT_TIMEOUT_MS,
      });

      upstreamSocket.on("open", () => {
        for (const frame of bufferedClientFrames.splice(0)) {
          upstreamSocket.send(frame);
        }
      });

      upstreamSocket.on("message", (raw) => {
        if (clientSocket.readyState === WebSocket.OPEN) {
          clientSocket.send(raw);
        }
      });

      upstreamSocket.on("close", (code, reason) => {
        if (clientSocket.readyState === WebSocket.OPEN || clientSocket.readyState === WebSocket.CONNECTING) {
          clientSocket.close(normalizeWsCloseCode(code), normalizeWsCloseReason(reason));
        }
      });

      upstreamSocket.on("error", (error) => {
        console.error("[voice][ws-bridge] upstream error:", error?.message || error);
        closeClientWithError("voice-upstream-ws-unavailable");
      });
    } catch (error) {
      console.error("[voice][ws-bridge] setup failed:", error?.message || error);
      closeClientWithError("voice-ws-bridge-setup-failed");
    }
  })();
});

server.on("upgrade", (req, socket, head) => {
  try {
    const requestUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (requestUrl.pathname !== VOICE_WS_PROXY_PATH) {
      socket.destroy();
      return;
    }

    if (!isAllowedVoiceWsOrigin(req)) {
      const origin = typeof req.headers.origin === "string" ? req.headers.origin : "";
      console.warn("[voice][ws-bridge] blocked origin", {
        origin,
        host: req.headers.host || "",
      });
      socket.destroy();
      return;
    }

    voiceWsBridgeServer.handleUpgrade(req, socket, head, (clientSocket) => {
      voiceWsBridgeServer.emit("connection", clientSocket, req, requestUrl);
    });
  } catch {
    socket.destroy();
  }
});

if (GASOLINERAS_AUTO_ENSURE_FRESH_ENABLED) {
  if (GASOLINERAS_STARTUP_ENSURE_FRESH) {
    setTimeout(() => {
      ensureGasolinerasFresh("startup").catch((error) => console.error("[ensure-fresh] startup", error?.message));
    }, 4000);
  }

  const intervalMs = Math.max(5, GASOLINERAS_AUTO_ENSURE_INTERVAL_MINUTES) * 60 * 1000;
  setInterval(() => {
    ensureGasolinerasFresh("interval").catch((error) => console.error("[ensure-fresh] interval", error?.message));
  }, intervalMs);
}

const startupBaseUrl = GATEWAY_PUBLIC_URL || `http://localhost:${PORT}`;

console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   🚀 Gateway API - Gasolineras                           ║
║                                                           ║
║   📍 URL:          ${startupBaseUrl}                     ║
║   📄 Docs:         ${startupBaseUrl}/docs                ║
║   📋 OpenAPI:      ${startupBaseUrl}/openapi.json        ║
║   🏥 Health:       ${startupBaseUrl}/health              ║
║                                                          ║
║   🔗 Servicios:                                          ║
║      • Usuarios:     ${USUARIOS_SERVICE}                 ║
║      • Gasolineras:  ${GASOLINERAS_SERVICE}              ║
║      • Recomendación: ${RECOMENDACION_SERVICE}           ║
║      • Voice:        ${VOICE_ASSISTANT_SERVICE}          ║
║      • EV Charging:   Integrado en Gasolineras           ║
║      • Prediction:    ${PREDICTION_SERVICE || "(no configurado)"}      ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
`);

console.log("🌐 CORS/WS origins configurados:", {
  frontendUrl: FRONTEND_URL,
  frontendUrls: FRONTEND_URLS,
  voiceWsAllowedOrigins: VOICE_WS_ALLOWED_ORIGINS,
  gatewayPublicUrl: GATEWAY_PUBLIC_URL,
  isProduction: IS_PRODUCTION,
});
