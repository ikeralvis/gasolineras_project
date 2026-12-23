import { useCallback, useEffect, useState } from "react";
import { createRepostaje, deleteRepostaje, getRepostajes, GarageUnavailableError } from "../api/garage";
import type { NuevoRepostaje, Repostaje } from "../lib/refuels";

export type RepostajesEstado = "loading" | "ready" | "unavailable" | "error";

/** Una sola petición de repostajes compartida por las pestañas de gasto y de registro. */
export function useRepostajes() {
  const [repostajes, setRepostajes] = useState<Repostaje[]>([]);
  const [estado, setEstado] = useState<RepostajesEstado>("loading");

  const cargar = useCallback(async () => {
    try {
      setRepostajes(await getRepostajes());
      setEstado("ready");
    } catch (err) {
      setEstado(err instanceof GarageUnavailableError ? "unavailable" : "error");
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const anadir = async (nuevo: NuevoRepostaje) => {
    const creado = await createRepostaje(nuevo);
    setRepostajes((prev) => [creado, ...prev]);
  };

  const borrar = async (id: number) => {
    await deleteRepostaje(id);
    setRepostajes((prev) => prev.filter((r) => r.id !== id));
  };

  return { repostajes, estado, anadir, borrar, recargar: cargar };
}
