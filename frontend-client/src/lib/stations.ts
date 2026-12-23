import { getBrandByRotulo } from "../data/brands";

export type FuelId = "g95" | "g98" | "diesel" | "dieselPlus";

export interface FuelDef {
  id: FuelId;
  /** Etiqueta corta para chips y marcadores. */
  label: string;
  /** Clave del precio en la respuesta de la API. */
  field: string;
}

export const FUELS: FuelDef[] = [
  { id: "g95", label: "G95", field: "Precio Gasolina 95 E5" },
  { id: "g98", label: "G98", field: "Precio Gasolina 98 E5" },
  { id: "diesel", label: "Diésel", field: "Precio Gasoleo A" },
  { id: "dieselPlus", label: "Diésel+", field: "Precio Gasoleo Premium" },
];

export const DEFAULT_FUEL: FuelId = "g95";

export function getFuel(id: FuelId): FuelDef {
  return FUELS.find((f) => f.id === id) ?? FUELS[0];
}

/** "1,459" | "1.459" | 1.459 -> 1.459; vacío o 0 -> null. */
export function parsePrice(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value !== "string") return null;
  const parsed = Number.parseFloat(value.replace(",", ".").trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function priceOf(station: Record<string, unknown>, fuel: FuelId): number | null {
  return parsePrice(station[getFuel(fuel).field]);
}

export function formatPrice(price: number | null, digits = 3): string {
  return price === null ? "—" : price.toFixed(digits).replace(".", ",");
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 10) * 100} m` : `${km.toFixed(km < 10 ? 1 : 0).replace(".", ",")} km`;
}

export type PriceTier = "cheap" | "mid" | "high";

export interface TierThresholds {
  low: number;
  high: number;
}

/** Terciles de los precios visibles: la tercera parte más barata es "barata", la más cara "cara". */
export function computeTiers(prices: number[]): TierThresholds | null {
  const sorted = [...prices.filter((p) => p > 0)].sort((a, b) => a - b);
  if (sorted.length < 3) return null;
  return {
    low: sorted[Math.floor((sorted.length - 1) / 3)],
    high: sorted[Math.floor(((sorted.length - 1) * 2) / 3)],
  };
}

export function tierOf(price: number | null, tiers: TierThresholds | null): PriceTier {
  if (price === null || !tiers) return "mid";
  if (price <= tiers.low) return "cheap";
  if (price >= tiers.high && tiers.high > tiers.low) return "high";
  return "mid";
}

export function brandIdOf(rotulo: string | undefined): string | null {
  return getBrandByRotulo(rotulo)?.id ?? null;
}

export function stationRotulo(station: Record<string, unknown>): string {
  return String(station["Rótulo"] ?? station.Rotulo ?? station.rotulo ?? "");
}

export function initialsOf(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N} ]/gu, "").trim();
  return (clean.slice(0, 2) || "GS").toUpperCase();
}

/** Desde este zoom el servidor (gasolineras-service) devuelve gasolineras sueltas; antes, clusters. */
export const STATION_MIN_ZOOM = 14;

/**
 * Zoom inicial según la densidad de gasolineras alrededor: en el centro de una ciudad
 * se queda cerca; en carretera o en el campo se aleja (sin llegar a los clusters).
 */
export function zoomForStationCount(currentZoom: number, count: number, minZoom = STATION_MIN_ZOOM): number {
  if (count >= 6) return currentZoom;
  // Por debajo de minZoom el servidor agrupa en clusters, así que no se aleja más.
  return Math.max(minZoom, currentZoom - (count >= 2 ? 1 : 2));
}

/**
 * Decide si se dibujan clusters o pines según lo que trae la respuesta, no solo el zoom:
 * así un desfase de umbral nunca deja el mapa vacío. Sin marcadores, manda el zoom.
 */
export function usesClusterMarkers(markers: ReadonlyArray<{ type: string }>, zoom: number): boolean {
  if (markers.some((m) => m.type === "cluster")) return true;
  if (markers.some((m) => m.type === "station")) return false;
  return zoom < STATION_MIN_ZOOM;
}
