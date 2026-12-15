import { getAuthToken } from './tokenStore';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

/** El token de sesión y las cookies solo viajan hacia la API propia, nunca hacia otro origen. */
function isOwnApiUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return true;
  try {
    const apiOrigin = new URL(API_BASE_URL || window.location.origin, window.location.origin).origin;
    return new URL(url).origin === apiOrigin;
  } catch {
    return false;
  }
}

function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const target = buildApiUrl(path);
  const ownApi = isOwnApiUrl(target);

  // Inyectar Bearer token si existe – evita el problema de ITP de Safari en iOS
  // (Safari bloquea cookies cross-origin; los headers Authorization no tienen esa restricción)
  const token = getAuthToken();
  if (ownApi && token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  // Auto-apply JSON header when body is plain text/json payload.
  if (init.body && !headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(target, {
    ...init,
    headers,
    credentials: ownApi ? "include" : "omit",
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
