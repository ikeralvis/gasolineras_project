export interface Candidate {
  id: string;
  price: number | null;
  distanceKm: number | null;
}

/** Lo que cuesta llenar allí contando el combustible de ir y volver. Sin distancia no se cuenta el viaje. */
export function fillCost(candidate: Candidate, liters: number, consumption: number): { tank: number; trip: number; total: number } | null {
  if (candidate.price === null) return null;
  const tank = candidate.price * liters;
  const trip = ((candidate.distanceKm ?? 0) * 2 * consumption) / 100 * candidate.price;
  return { tank, trip, total: tank + trip };
}
