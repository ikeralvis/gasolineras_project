import { FUELS, type FuelId } from "../../lib/stations";

/** Valor que guarda el perfil (nombre del campo de precio de la API) para cada combustible. */
export const COMBUSTIBLES = [
  { value: "Precio Gasolina 95 E5", label: "Gasolina 95 E5", color: "#16a34a" },
  { value: "Precio Gasolina 98 E5", label: "Gasolina 98 E5", color: "#0d9488" },
  { value: "Precio Gasoleo A", label: "Gasóleo A", color: "#2563eb" },
  { value: "Precio Gasoleo B", label: "Gasóleo B", color: "#4f46e5" },
  { value: "Precio Gasoleo Premium", label: "Gasóleo Premium", color: "#7c3aed" },
];

export const DEFAULT_COMBUSTIBLE = "Precio Gasolina 95 E5";

export function deriveCarFuelType(fuel: string): "gasolina" | "diesel" {
  return fuel.includes("Gasolina") ? "gasolina" : "diesel";
}

/** Combustible del perfil -> id de repostaje (g95, diesel...). */
export function fuelIdOfProfile(profileFuel: string | undefined): FuelId {
  return FUELS.find((f) => f.field === profileFuel)?.id ?? "g95";
}
