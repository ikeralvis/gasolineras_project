import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./tokenStore', () => ({ getAuthToken: () => 'token-secreto' }));

describe('apiFetch', () => {
  const fetchMock = vi.fn(async () => new Response('{}'));

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('envía el token y las cookies a la API propia', async () => {
    const { apiFetch } = await import('./http');
    await apiFetch('/api/gasolineras');
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer token-secreto');
    expect(init.credentials).toBe('include');
  });

  it('no filtra el token ni las cookies a otro origen', async () => {
    const { apiFetch } = await import('./http');
    await apiFetch('https://tercero.example.com/recolecta');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://tercero.example.com/recolecta');
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
    expect(init.credentials).toBe('omit');
  });
});
