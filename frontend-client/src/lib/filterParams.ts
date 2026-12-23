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

/** ?brand=: ids separados por comas, o "mine". Acepta las etiquetas antiguas ("Repsol"). */
export function parseBrandsParam(value: string | null): string[] {
  const ids = (value ?? "").toLowerCase().split(",");
  if (ids.includes("mine")) return ["mine"];
  return BRANDS.map((b) => b.id).filter((id) => ids.includes(id));
}

/** Precio máximo válido o null (también mientras se está escribiendo "1,"). */
export function parsePriceParam(value: string | null): number | null {
  const price = Number((value ?? "").replace(",", "."));
  return price > 0 && price < 10 ? price : null;
}

/** Marcas elegidas como texto que el servidor busca en el rótulo. "mine" usa las del usuario. */
export function brandQuery(brands: string[], mine: Iterable<string>): string {
  const ids = brands[0] === "mine" ? new Set(mine) : new Set(brands);
  return BRANDS.filter((b) => ids.has(b.id)).flatMap((b) => b.keywords).join(",");
}
