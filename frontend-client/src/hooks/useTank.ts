import { useEffect, useState } from "react";
import { getVehiculo } from "../api/garage";
import { useAuth } from "../contexts/AuthContext";

export const DEFAULT_LITERS = 50;
export const DEFAULT_CONSUMPTION = 6.5;

/** Depósito y consumo del perfil; sin sesión o sin dato, los de un turismo medio. */
export function useTank() {
  const { user } = useAuth();
  const [tank, setTank] = useState({ liters: DEFAULT_LITERS, consumption: DEFAULT_CONSUMPTION });

  useEffect(() => {
    if (!user) return;
    getVehiculo()
      .then((v) => setTank({ liters: v.deposito_litros ?? DEFAULT_LITERS, consumption: v.consumo_l100 ?? DEFAULT_CONSUMPTION }))
      .catch(() => { /* se quedan los valores por defecto */ });
  }, [user]);

  return tank;
}
