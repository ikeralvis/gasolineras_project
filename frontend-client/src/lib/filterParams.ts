import { BRANDS } from "../data/brands";
import { FUELS, DEFAULT_FUEL, type FuelId } from "./stations";

export const FUEL_STORAGE_KEY = "tg_fuel";

/** Valor de ?fuel= válido o null (los inválidos se ignoran). */
export function parseFuelParam(value: string | null): FuelId | null {
  return FUELS.some((f) => f.id === value) ? (value as FuelId) : null;
}

/** Valor de ?brand= válido ("mine" o id de marca) o null. */
export function parseBrandParam(value: string | null): string | null {
  if (value === "mine") return value;
  return BRANDS.some((b) => b.id === value) ? (value as string) : null;
}

/** Combustible guardado en este navegador; el de por defecto si no hay o no es válido. */
export function readSavedFuel(): FuelId {
  const saved = localStorage.getItem(FUEL_STORAGE_KEY);
  return FUELS.some((f) => f.id === saved) ? (saved as FuelId) : DEFAULT_FUEL;
}
