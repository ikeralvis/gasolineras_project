import { apiFetch } from "./http";
import type { NuevoRepostaje, Repostaje } from "../lib/refuels";

export interface Vehiculo {
  deposito_litros: number | null;
  consumo_l100: number | null;
}

/** 503: la migración de la base de datos aún no está aplicada. La UI lo muestra como "no disponible". */
export class GarageUnavailableError extends Error {
  constructor() {
    super("garage-unavailable");
    this.name = "GarageUnavailableError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(`/api/usuarios${path}`, init);
  if (res.status === 503) throw new GarageUnavailableError();
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
    throw new Error(body.error ?? body.detail ?? `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const getVehiculo = () => request<Vehiculo>("/vehiculo");

export const saveVehiculo = (vehiculo: Vehiculo) =>
  request<Vehiculo>("/vehiculo", { method: "PUT", body: JSON.stringify(vehiculo) });

export const getRepostajes = () => request<Repostaje[]>("/repostajes");

export const createRepostaje = (repostaje: NuevoRepostaje) =>
  request<Repostaje>("/repostajes", { method: "POST", body: JSON.stringify(repostaje) });

export const deleteRepostaje = (id: number) => request<void>(`/repostajes/${id}`, { method: "DELETE" });
