// Utilidades de seguridad para el proxy: el gateway construye URLs hacia los servicios
// internos concatenando la ruta que llega del navegador. El host está fijado por
// configuración, pero una ruta con `..` podría salir del prefijo previsto dentro del mismo
// servicio, así que se rechaza antes de reenviar.

const TRAVERSAL_SEGMENT = /(^|[\\/])\.\.?([\\/]|$)/;

function safeDecode(value) {
  let current = value;
  // Decodifica hasta dos veces para cazar %252e%252e y similares.
  for (let i = 0; i < 2; i += 1) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      current = decoded;
    } catch {
      return null;
    }
  }
  return current;
}

/** true si la ruta es segura para concatenarla a la URL de un servicio interno. */
export function isSafeProxyPath(rawPath) {
  if (typeof rawPath !== "string") return false;
  const decoded = safeDecode(rawPath);
  if (decoded === null) return false;
  for (const candidate of [rawPath, decoded]) {
    if (candidate.includes("\\")) return false;
    if (candidate.includes("\0")) return false;
    if (TRAVERSAL_SEGMENT.test(candidate)) return false;
    if (candidate.includes("//")) return false;
  }
  return true;
}

/** Quita saltos de línea y caracteres de control para que un dato externo no falsee el log. */
export function sanitizeForLog(value) {
  let out = "";
  for (const ch of String(value ?? "")) {
    const code = ch.codePointAt(0);
    const control = code < 0x20 || code === 0x7f || code === 0x2028 || code === 0x2029;
    out += control ? " " : ch;
  }
  return out.slice(0, 300);
}

const PUBLIC_GAS_POSTS = new Set(["/markers", "/ev/markers"]);

// Cerrado por defecto: en gasolineras solo las lecturas y los dos POST de mapa son públicos.
export function isPublicGasRequest(method, gasPath) {
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;
  return method === "POST" && PUBLIC_GAS_POSTS.has(gasPath);
}
