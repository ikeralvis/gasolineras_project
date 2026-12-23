const CLOUD_RUN_SERVICE_AUTH_ENABLED =
  (process.env.CLOUD_RUN_SERVICE_AUTH_ENABLED || "true").toLowerCase() === "true";
const CLOUD_RUN_AUTH_TIMEOUT_MS = Number(process.env.CLOUD_RUN_AUTH_TIMEOUT_MS || 1800);

const tokenCache = new Map();

function isCloudRunServiceUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname.endsWith(".run.app");
  } catch {
    return false;
  }
}

function decodeJwtExpiryMs(token) {
  try {
    const [, payload] = token.split(".");
    if (!payload) return null;
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!decoded?.exp) return null;
    return Number(decoded.exp) * 1000;
  } catch {
    return null;
  }
}

async function fetchIdTokenFromMetadata(audience) {
  const cached = tokenCache.get(audience);
  if (cached && cached.expiresAtMs - Date.now() > 60_000) {
    return cached.token;
  }

  const metadataUrl =
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity" +
    `?audience=${encodeURIComponent(audience)}&format=full`;

  const response = await fetch(metadataUrl, {
    headers: { "Metadata-Flavor": "Google" },
    signal: AbortSignal.timeout(CLOUD_RUN_AUTH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`metadata token HTTP ${response.status}`);
  }

  const token = (await response.text()).trim();
  const expiresAtMs = decodeJwtExpiryMs(token) || Date.now() + 5 * 60 * 1000;
  tokenCache.set(audience, { token, expiresAtMs });
  return token;
}

async function buildHeadersWithCloudRunAuth(url, inputHeaders = {}) {
  const headers = { ...inputHeaders };

  if (!CLOUD_RUN_SERVICE_AUTH_ENABLED || !isCloudRunServiceUrl(url)) {
    return headers;
  }

  if (headers["X-Serverless-Authorization"] || headers["x-serverless-authorization"]) {
    return headers;
  }

  const audience = new URL(url).origin;
  const idToken = await fetchIdTokenFromMetadata(audience);
  headers["X-Serverless-Authorization"] = `Bearer ${idToken}`;
  return headers;
}

export async function getCloudRunIdTokenForUrl(url) {
  if (!CLOUD_RUN_SERVICE_AUTH_ENABLED || !isCloudRunServiceUrl(url)) {
    return null;
  }

  const audience = new URL(url).origin;
  return fetchIdTokenFromMetadata(audience);
}

// Timeout por defecto según la ruta upstream; el llamador puede pasar `timeoutMs`.
export function upstreamTimeoutMs(url) {
  let pathname;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return 15_000;
  }
  if (/^\/gasolineras\/(sync|ensure-fresh|export-raw-parquet|daily-sync-export)(\/|$)/.test(pathname)) {
    return 300_000;
  }
  if (/^\/(routing|recomendacion|voice)(\/|$)/.test(pathname)) {
    return 60_000;
  }
  return 15_000;
}

export async function fetchWithCloudRunAuth(url, options = {}) {
  const { timeoutMs, signal: callerSignal, ...init } = options;
  const timeoutSignal = AbortSignal.timeout(timeoutMs ?? upstreamTimeoutMs(url));
  const headers = await buildHeadersWithCloudRunAuth(url, init.headers || {});
  return fetch(url, {
    ...init,
    headers,
    signal: callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal,
  });
}
