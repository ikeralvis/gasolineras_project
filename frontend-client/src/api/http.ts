import { getAuthToken } from './tokenStore';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

/**
 * apiFetch solo habla con la API propia: la URL final se resuelve contra el origen de la API
 * y se rechaza si acaba en otro (URL absoluta ajena, //host, esquemas raros).
 */
function buildApiUrl(path: string): string {
  const apiOrigin = new URL(API_BASE_URL || window.location.origin, window.location.origin).origin;
  const candidate = /^https?:\/\//i.test(path) ? path : `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const resolved = new URL(candidate, window.location.origin);
  if (resolved.origin !== apiOrigin) {
    throw new Error("apiFetch solo admite URLs de la API propia");
  }
  return resolved.href;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const target = buildApiUrl(path);

  // Inyectar Bearer token si existe – evita el problema de ITP de Safari en iOS
  // (Safari bloquea cookies cross-origin; los headers Authorization no tienen esa restricción)
  const token = getAuthToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  // Auto-apply JSON header when body is plain text/json payload.
  if (init.body && !headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(target, {
    ...init,
    headers,
    credentials: "include",
  });
}

export async function apiFetchJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, init);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = (body as { detail?: string; error?: string })?.detail
      ?? (body as { detail?: string; error?: string })?.error
      ?? `Request failed with status ${response.status}`;
    throw new Error(detail);
  }

  return response.json() as Promise<T>;
}

export { API_BASE_URL };
