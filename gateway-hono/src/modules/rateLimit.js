// Límite por IP en memoria, con memoria acotada: al llenarse se descartan las entradas caducadas
// y, si no basta, la más antigua. Es por instancia; con varias instancias el límite es por instancia.

export const RATE_LIMITED_PATHS = /^\/api\/(gasolineras|recomendaciones?|routing|geocoding|charging)(\/|$)/;

export function createRateLimiter({ limit, windowMs, maxKeys = 10_000, now = () => Date.now() }) {
  const hits = new Map();

  function evict(t) {
    for (const [key, entry] of hits) {
      if (entry.resetAt <= t) hits.delete(key);
    }
    if (hits.size >= maxKeys) hits.delete(hits.keys().next().value);
  }

  function consume(key) {
    const t = now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      if (!entry && hits.size >= maxKeys) evict(t);
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > limit) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - t) / 1000)) };
    }
    return { allowed: true };
  }

  return { consume, size: () => hits.size };
}

// CF-Connecting-IP si existe; si no, el último salto de X-Forwarded-For; si no, la IP del socket.
export function clientIp(c) {
  const cf = c.req.header("CF-Connecting-IP")?.trim();
  if (cf) return cf;
  const hops = (c.req.header("X-Forwarded-For") || "").split(",");
  const last = hops[hops.length - 1]?.trim();
  if (last) return last;
  return c.env?.incoming?.socket?.remoteAddress || "unknown";
}

export function rateLimitMiddleware({ limit = 300, windowMs = 60_000, isTrusted = () => false, now } = {}) {
  const limiter = createRateLimiter({ limit, windowMs, now });
  return async (c, next) => {
    if (!RATE_LIMITED_PATHS.test(new URL(c.req.url).pathname) || isTrusted(c)) {
      return next();
    }
    const result = limiter.consume(clientIp(c));
    if (!result.allowed) {
      c.header("Retry-After", String(result.retryAfterSec));
      return c.json({ error: "Demasiadas peticiones, inténtalo más tarde" }, 429);
    }
    await next();
  };
}
