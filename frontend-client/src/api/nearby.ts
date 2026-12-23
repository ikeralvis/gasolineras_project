import { apiFetch, API_BASE_URL } from "./http";
import { normalizeStationKeys } from "./gasolineras";
import type { FuelId } from "../lib/stations";

export type ServerSort = "distance" | "price";

export interface NearbyQuery {
  lat: number;
  lon: number;
  km: number;
  fuel: FuelId;
  sort: ServerSort;
  signal?: AbortSignal;
}

const ORDEN: Record<ServerSort, string> = { distance: "distancia", price: "precio" };

/** Gasolineras dentro del radio, ordenadas y limitadas por el servidor (el orden no se recalcula en cliente). */
export async function getGasolinerasCercaOrdenadas(q: NearbyQuery): Promise<any[]> {
  const params = new URLSearchParams({
    lat: String(q.lat),
    lon: String(q.lon),
    km: String(q.km),
    limit: "100",
    orden: ORDEN[q.sort],
    fuel: q.fuel,
  });
  const res = await apiFetch(`${API_BASE_URL}/api/gasolineras/cerca?${params}`, { signal: q.signal });
  if (!res.ok) throw new Error(`Gasolineras cerca: HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data.gasolineras)) throw new Error("Gasolineras cerca: respuesta sin lista");
  return data.gasolineras.map((g: any) => normalizeStationKeys(g));
}

/** Listado completo sin ubicación: sin truncar, así que sí admite ordenar y filtrar en cliente. */
export async function getGasolinerasTodas(signal?: AbortSignal): Promise<any[]> {
  const res = await apiFetch(`${API_BASE_URL}/api/gasolineras`, { signal });
  if (!res.ok) throw new Error(`Gasolineras: HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.gasolineras) ? data.gasolineras.map((g: any) => normalizeStationKeys(g)) : [];
}
