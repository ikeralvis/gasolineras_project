import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../api/http';

interface Favorito {
  ideess: string;
  created_at: string;
}

export const GUEST_FAVORITES_KEY = 'tankgo.favorites';
export const GUEST_FAVORITES_MAX = 50;

const FAVORITES_CACHE_TTL_MS = 60 * 1000;
const VALID_ID = /^[\w-]{1,20}$/;

let sharedFavoritos: string[] | null = null;
let sharedUpdatedAt = 0;
let sharedRequest: Promise<string[]> | null = null;
let migrationRequest: Promise<void> | null = null;
// Copia en memoria por si el navegador no deja escribir en localStorage (modo privado, cuota).
let guestMemory: string[] | null = null;
const sharedListeners = new Set<(ids: string[]) => void>();

function arraysEqual(a: string[], b: string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function notifyShared(ids: string[]) {
  for (const listener of sharedListeners) {
    listener(ids);
  }
}

function setSharedFavoritos(ids: string[]) {
  const unique = [...new Set(ids)];
  sharedFavoritos = unique;
  sharedUpdatedAt = Date.now();
  notifyShared(unique);
}

/** Favoritas sin cuenta: lista de ids en localStorage. Datos corruptos se ignoran. */
function readGuestFavorites(): string[] {
  let raw: string | null | undefined = null;
  try {
    raw = localStorage.getItem(GUEST_FAVORITES_KEY);
  } catch {
    raw = null;
  }
  if (raw) {
    try {
      const data: unknown = JSON.parse(raw);
      if (Array.isArray(data)) {
        const ids = data.filter((id): id is string => typeof id === 'string' && VALID_ID.test(id));
        return [...new Set(ids)].slice(0, GUEST_FAVORITES_MAX);
      }
    } catch {
      // JSON corrupto: se usa la copia en memoria
    }
  }
  return guestMemory ?? [];
}

function writeGuestFavorites(ids: string[]): string[] {
  const list = [...new Set(ids)].slice(0, GUEST_FAVORITES_MAX);
  try {
    localStorage.setItem(GUEST_FAVORITES_KEY, JSON.stringify(list));
    guestMemory = null;
  } catch {
    // modo privado o cuota llena: la lista sigue viva en memoria durante la sesión
    guestMemory = list;
  }
  return list;
}

function setGuestFavorites(ids: string[]) {
  const list = writeGuestFavorites(ids);
  notifyShared(list);
}

/** Al iniciar sesión sube las favoritas locales; solo borra las que el servidor ha guardado. */
async function migrateGuestFavorites(serverIds: string[]): Promise<void> {
  const local = readGuestFavorites();
  const migrated = local.filter((id) => serverIds.includes(id));

  for (const id of local) {
    if (serverIds.includes(id)) continue;
    try {
      const response = await apiFetch('/api/usuarios/favoritos', {
        method: 'POST',
        body: JSON.stringify({ ideess: id }),
      });
      if (response.ok) migrated.push(id);
    } catch {
      // sin red: queda en local para el siguiente intento
    }
  }

  if (migrated.length === 0) return;
  writeGuestFavorites(local.filter((id) => !migrated.includes(id)));
  setSharedFavoritos([...serverIds, ...migrated]);
}

async function fetchSharedFavoritos(forceRefresh = false): Promise<string[]> {
  if (
    !forceRefresh &&
    Array.isArray(sharedFavoritos) &&
    Date.now() - sharedUpdatedAt < FAVORITES_CACHE_TTL_MS
  ) {
    return sharedFavoritos;
  }

  if (sharedRequest) {
    return sharedRequest;
  }

  sharedRequest = (async () => {
    const response = await apiFetch('/api/usuarios/favoritos');
    if (!response.ok) {
      throw new Error('Error al cargar favoritos');
    }

    const data: Favorito[] = await response.json();
    const ids = data.map((f) => f.ideess);
    setSharedFavoritos(ids);
    return ids;
  })().finally(() => {
    sharedRequest = null;
  });

  return sharedRequest;
}

export function useFavorites() {
  const { isAuthenticated } = useAuth();
  const [favoritos, setFavoritos] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sin sesión: lista local del dispositivo. Con sesión: lista del servidor (y migración de la local).
  const cargarFavoritos = useCallback(async (forceRefresh = false) => {
    if (!isAuthenticated) {
      sharedFavoritos = null;
      sharedUpdatedAt = 0;
      setFavoritos(readGuestFavorites());
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let ids = await fetchSharedFavoritos(forceRefresh);
      if (readGuestFavorites().length > 0) {
        migrationRequest ??= migrateGuestFavorites(ids).finally(() => {
          migrationRequest = null;
        });
        await migrationRequest;
        ids = sharedFavoritos ?? ids;
      }
      setFavoritos((prev) => (arraysEqual(prev, ids) ? prev : ids));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al cargar favoritos';
      setError(message);
      console.error('Error cargando favoritos:', err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const listener = (ids: string[]) => {
      setFavoritos((prev) => (arraysEqual(prev, ids) ? prev : ids));
    };
    sharedListeners.add(listener);

    if (Array.isArray(sharedFavoritos)) {
      setFavoritos(sharedFavoritos);
    }

    return () => {
      sharedListeners.delete(listener);
    };
  }, []);

  // Cargar favoritos al montar o cuando cambie el estado de autenticación
  useEffect(() => {
    void cargarFavoritos(false);
  }, [cargarFavoritos]);

  // Verificar si una gasolinera es favorita
  const esFavorito = useCallback((ideess: string): boolean => {
    return favoritos.includes(ideess);
  }, [favoritos]);

  // Añadir favorito
  const agregarFavorito = async (ideess: string) => {
    if (esFavorito(ideess)) {
      return true;
    }

    if (!isAuthenticated) {
      const current = readGuestFavorites();
      if (current.length >= GUEST_FAVORITES_MAX) {
        throw new Error(`Sin cuenta puedes guardar hasta ${GUEST_FAVORITES_MAX} favoritos`);
      }
      setGuestFavorites([...current, ideess]);
      return true;
    }

    setError(null);

    try {
      const response = await apiFetch('/api/usuarios/favoritos', {
        method: 'POST',
        body: JSON.stringify({ ideess }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al agregar favorito');
      }

      const next = new Set(sharedFavoritos ?? favoritos);
      next.add(ideess);
      setSharedFavoritos([...next]);
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al agregar favorito';
      setError(message);
      console.error('Error agregando favorito:', err);
      throw err;
    }
  };

  // Eliminar favorito
  const eliminarFavorito = async (ideess: string) => {
    if (!isAuthenticated) {
      setGuestFavorites(readGuestFavorites().filter((id) => id !== ideess));
      return true;
    }

    setError(null);

    try {
      const response = await apiFetch(`/api/usuarios/favoritos/${ideess}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al eliminar favorito');
      }

      const next = (sharedFavoritos ?? favoritos).filter((id) => id !== ideess);
      setSharedFavoritos(next);
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al eliminar favorito';
      setError(message);
      console.error('Error eliminando favorito:', err);
      throw err;
    }
  };

  // Toggle favorito (añadir si no existe, eliminar si existe)
  const toggleFavorito = async (ideess: string) => {
    if (esFavorito(ideess)) {
      await eliminarFavorito(ideess);
    } else {
      await agregarFavorito(ideess);
    }
  };

  return {
    favoritos,
    loading,
    error,
    esFavorito,
    agregarFavorito,
    eliminarFavorito,
    toggleFavorito,
    recargar: cargarFavoritos,
  };
}
