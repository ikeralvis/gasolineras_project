import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFavorites, GUEST_FAVORITES_KEY, GUEST_FAVORITES_MAX } from './useFavorites';
import { useAuth } from '../contexts/AuthContext';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: vi.fn(),
}));

// localStorage de test con almacén real en memoria (el mock global no guarda nada)
let store: Record<string, string> = {};

describe('useFavorites sin sesión', () => {
  beforeEach(() => {
    store = {};
    vi.mocked(localStorage.getItem).mockImplementation((key: string) => store[key] ?? null);
    vi.mocked(localStorage.setItem).mockImplementation((key: string, value: string) => {
      store[key] = String(value);
    });
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as ReturnType<typeof useAuth>);
    globalThis.fetch = vi.fn();
  });

  it('guarda y quita favoritas en este dispositivo sin llamar a la API', async () => {
    const { result } = renderHook(() => useFavorites());

    await act(async () => {
      await result.current.agregarFavorito('111');
      await result.current.agregarFavorito('222');
    });
    expect(result.current.favoritos).toEqual(['111', '222']);
    expect(JSON.parse(store[GUEST_FAVORITES_KEY])).toEqual(['111', '222']);

    await act(async () => {
      await result.current.toggleFavorito('111');
    });
    expect(result.current.esFavorito('111')).toBe(false);
    expect(result.current.favoritos).toEqual(['222']);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('ignora datos corruptos en localStorage sin romper', () => {
    store[GUEST_FAVORITES_KEY] = '{roto';

    const { result } = renderHook(() => useFavorites());

    expect(result.current.favoritos).toEqual([]);
  });

  it('no deja pasar de 50 favoritas sin cuenta', async () => {
    store[GUEST_FAVORITES_KEY] = JSON.stringify(Array.from({ length: GUEST_FAVORITES_MAX }, (_, i) => String(i + 1)));
    const { result } = renderHook(() => useFavorites());

    await expect(result.current.agregarFavorito('999')).rejects.toThrow();
    expect(result.current.favoritos).toHaveLength(GUEST_FAVORITES_MAX);
  });

  // Va al final: deja una copia en memoria que los tests anteriores no deben heredar
  it('sigue funcionando en modo privado (localStorage no escribible)', async () => {
    vi.mocked(localStorage.setItem).mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const { result } = renderHook(() => useFavorites());

    await act(async () => {
      await result.current.agregarFavorito('333');
    });

    expect(result.current.favoritos).toEqual(['333']);
  });
});
