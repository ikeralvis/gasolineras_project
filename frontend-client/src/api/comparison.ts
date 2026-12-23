import { apiFetch } from "./http";
import type { FuelId } from "../lib/stations";

export interface PriceComparisonData {
  fuel: string;
  radio_km: number;
  /** Gasolineras con precio en el radio. */
  muestra: number;
  precio: number | null;
  /** Posición por precio (1 = la más barata); null si la muestra es demasiado pequeña. */
  puesto: number | null;
  mediana: number | null;
  minimo: number | null;
  /** precio - mediana, en €/L: negativo = más barata que la zona. */
  diferencia_mediana: number | null;
}

/** Null ante cualquier error o 404: la comparación es opcional y no debe romper la ficha. */
export async function fetchPriceComparison(ideess: string, fuel: FuelId, radioKm = 5): Promise<PriceComparisonData | null> {
  try {
    const res = await apiFetch(`/api/gasolineras/${encodeURIComponent(ideess)}/comparacion?fuel=${fuel}&radio_km=${radioKm}`);
    if (!res.ok) return null;
    return (await res.json()) as PriceComparisonData;
  } catch {
    return null;
  }
}
