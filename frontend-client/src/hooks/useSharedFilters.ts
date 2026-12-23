import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FUEL_STORAGE_KEY, parseBrandsParam, parseFuelParam } from "../lib/filterParams";

const STORAGE_KEY = "tg_search";
/** Filtros que mapa y lista comparten; el resto de parámetros son de cada pantalla. */
const SHARED = ["fuel", "brand", "max"] as const;

type Stored = Partial<Record<(typeof SHARED)[number], string>>;

function readStored(): Stored {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Stored;
  } catch {
    return {};
  }
}

function saveStored(value: Stored) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch { /* modo privado: los filtros siguen en la URL */ }
}

/** La URL manda; lo que no esté en ella sale de la última búsqueda de esta pestaña. */
export function useSharedFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [stored, setStored] = useState(readStored);

  // Un enlace compartido también se recuerda al cambiar de pantalla.
  useEffect(() => {
    const next = readStored();
    for (const key of SHARED) {
      const value = searchParams.get(key);
      if (value !== null) next[key] = value;
    }
    saveStored(next);
    setStored(next);
  }, [searchParams]);

  const get = (key: (typeof SHARED)[number]) => searchParams.get(key) ?? stored[key] ?? null;

  /** Cambia parámetros (compartidos o no) en una sola escritura; null o "" los borra. */
  const setParams = useCallback((patch: Record<string, string | null>) => {
    const next = readStored();
    for (const key of SHARED) {
      if (!(key in patch)) continue;
      if (patch[key]) next[key] = patch[key];
      else delete next[key];
    }
    saveStored(next);
    setStored(next);
    if (patch.fuel) localStorage.setItem(FUEL_STORAGE_KEY, patch.fuel);
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(patch)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  const maxText = get("max") ?? "";
  return {
    searchParams,
    setParams,
    fuel: parseFuelParam(get("fuel")),
    brands: parseBrandsParam(get("brand")),
    maxText,
  };
}
