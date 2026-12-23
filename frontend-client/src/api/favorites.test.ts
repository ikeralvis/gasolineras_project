import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchGasolinerasLote } from './favorites';

describe('fetchGasolinerasLote', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  it('pide todas las favoritas en una sola petición al lote', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ gasolineras: [{ IDEESS: '1' }, { IDEESS: '2' }, { IDEESS: '3' }] }),
    } as Response);

    const gasolineras = await fetchGasolinerasLote(['1', '2', '3']);

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    const url = String(vi.mocked(globalThis.fetch).mock.calls[0][0]);
    expect(url).toMatch(/\/api\/gasolineras\/lote\?ids=1,2,3$/);
    expect(gasolineras.map((g) => g.IDEESS)).toEqual(['1', '2', '3']);
  });
});
