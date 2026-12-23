import type { ForecastPoint } from "../lib/advice";
import { Gasolinera } from "./types";
import { apiFetch } from "./http";
import { readSavedMarkers, saveMarkers } from "../lib/offline";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export interface GasolinerasBoundingBox {
  lat_ne: number;
  lon_ne: number;
  lat_sw: number;
  lon_sw: number;
  zoom: number;
  /** g95 | g98 | diesel | dieselPlus: el precio de clusters y pines depende de él. */
  fuel: string;
  marcas?: string;
  precio_max?: number;
}

export interface GasClusterMarker {
  type: "cluster";
  latitude: number;
  longitude: number;
  count: number;
  min_precio?: string;
  min_precio_95_e5?: string;
}

export interface GasStationMarker {
  type: "station";
  station: {
    IDEESS: string;
    Rótulo: string;
    Municipio: string;
    Provincia: string;
    Latitud: number;
    Longitud: number;
    ["Precio Gasolina 95 E5"]: string;
    ["Precio Gasoleo A"]: string;
  };
}

export type GasMarker = GasClusterMarker | GasStationMarker;

export function normalizeStationKeys(raw: any) {
  const rotulo = raw?.["Rótulo"] ?? raw?.Rotulo ?? "";
  const direccion = raw?.["Dirección"] ?? raw?.Direccion ?? "";

  return {
    ...raw,
    // Compatibilidad: backend nuevo (Rotulo/Direccion) + frontend legado (Rótulo/Dirección)
    "Rótulo": rotulo,
    Rotulo: rotulo,
    "Dirección": direccion,
    Direccion: direccion,
  };
}

export async function getGasolineras(): Promise<Gasolinera[]> {
  const res = await apiFetch(`${API_BASE_URL}/api/gasolineras`);
  const data = await res.json();
  const gasolineras = Array.isArray(data.gasolineras)
    ? data.gasolineras.map((g: any) => normalizeStationKeys(g))
    : [];

  // El backend devuelve { gasolineras: [...] } así que entramos al array
  return gasolineras.map((g: any) => ({
    IDEESS: g.IDEESS,
    rotulo: g["Rótulo"],
    municipio: g.Municipio,
    provincia: g.Provincia,
    direccion: g["Dirección"],
    gasolina95: Number.parseFloat((g["Precio Gasolina 95 E5"] || "0").replace(",", ".")) || null,
    gasoleoA: Number.parseFloat((g["Precio Gasoleo A"] || "0").replace(",", ".")) || null,
    lat: g.Latitud,
    lng: g.Longitud
  }));
}

export async function getGasolinerasCerca(lat: number, lon: number, km: number): Promise<any[]> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/gasolineras/cerca?lat=${lat}&lon=${lon}&km=${km}`);

    if (!res.ok) {
      console.error(`❌ Error en la API ${res.status}`);
      return []; // Devolver array vacío
    }

    const data = await res.json();

    // El backend devuelve { gasolineras: [...] }
    if (!data.gasolineras || !Array.isArray(data.gasolineras)) {
      console.error("⚠️ Respuesta inesperada: gasolineras no es un array");
      return [];
    }

    // Devolver los datos tal como vienen del backend, sin transformar
    // Así mantienen la misma estructura que getGasolineras()
    return data.gasolineras.map((g: any) => normalizeStationKeys(g));
  } catch (error) {
    console.error("❌ Error en getGasolinerasCerca:", error);
    return [];
  }
}

/** Sin conexión devuelve la última respuesta guardada; un error del servidor sigue siendo un error. */
export async function fetchGasMarkers(viewport: GasolinerasBoundingBox): Promise<GasMarker[]> {
  try {
    const markers = await requestGasMarkers(viewport);
    // Solo la búsqueda sin filtros sirve como respaldo sin conexión.
    if (markers.length > 0 && !viewport.marcas && !viewport.precio_max) saveMarkers(markers);
    return markers;
  } catch (error) {
    const saved = navigator.onLine === false ? readSavedMarkers<GasMarker>() : null;
    if (saved) return saved.markers;
    throw error;
  }
}

async function requestGasMarkers(viewport: GasolinerasBoundingBox): Promise<GasMarker[]> {
  const res = await apiFetch(`${API_BASE_URL}/api/gasolineras/markers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(viewport),
  });

  if (!res.ok) {
    throw new Error(`Gas markers request failed: ${res.status}`);
  }

  const data = await res.json();
  if (!Array.isArray(data.markers)) {
    return [];
  }

  return data.markers.map((marker: any) => {
    if (marker?.type !== 'station' || !marker.station) {
      return marker;
    }

    return {
      ...marker,
      station: normalizeStationKeys(marker.station),
    };
  });
}

export async function getHistorialPrecios(ideess: string, dias: number = 30): Promise<any> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/gasolineras/${ideess}/historial?dias=${dias}`);
    
    if (!res.ok) {
      console.error(`❌ Error al obtener historial ${res.status}`);
      return null;
    }
    
    const data = await res.json();
    return data;
  } catch (error) {
    console.error("❌ Error en getHistorialPrecios:", error);
    return null;
  }
}

export interface SnapshotStatus {
  total: number;
  last_sync_at: string | null;
  age_hours: number | null;
  is_stale: boolean;
}

export async function getSnapshotStatus(): Promise<SnapshotStatus | null> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/gasolineras/snapshot`);
    if (!res.ok) return null;
    const data = await res.json();
    return {
      total: Number(data.total ?? 0),
      last_sync_at: data.last_sync_at ?? null,
      age_hours: data.age_hours ?? null,
      is_stale: Boolean(data.is_stale),
    };
  } catch {
    return null;
  }
}

export interface PredictionStatus {
  run_date: string | null;
  updated_at: string | null;
  age_days: number | null;
  is_stale: boolean;
  rows: number;
  stations: number;
}

export async function getPredictionStatus(): Promise<PredictionStatus | null> {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/prediction/status`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as PredictionStatus) : null;
  } catch {
    return null;
  }
}

async function getJson(path: string) {
  const res = await apiFetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getStation(id: string) {
  return normalizeStationKeys(await getJson(`/api/gasolineras/${encodeURIComponent(id)}`));
}

export async function getStationNeighbours(id: string) {
  const data = await getJson(`/api/gasolineras/${encodeURIComponent(id)}/cercanas`);
  return (data.gasolineras_cercanas ?? []).map(normalizeStationKeys);
}

export async function getForecast(id: string): Promise<ForecastPoint[]> {
  const data = await getJson(`/api/prediction/batch?ideess=${encodeURIComponent(id)}`);
  return data.by_station?.[id] ?? [];
}
