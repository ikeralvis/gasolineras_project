import { getAuthToken } from './tokenStore';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

/** apiFetch solo habla con la API propia: una URL absoluta de otro origen se rechaza. */
function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    const apiOrigin = new URL(API_BASE_URL || window.location.origin, window.location.origin).origin;
    if (new URL(path).origin !== apiOrigin) {
      throw new Error("apiFetch solo admite URLs de la API propia");
    }
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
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
