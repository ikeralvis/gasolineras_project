/** Umbral a partir del cual un cambio previsto merece decidir: 1 céntimo por litro. */
const MIN_CHANGE = 0.01;

export interface ForecastPoint {
  fuel: string;
  forecast_date: string;
  run_date: string;
  precio_predicho: number;
  /** El job solo lo marca si en las últimas semanas acertó más que suponer "no cambia". */
  fiable?: boolean;
}

export interface Advice {
  action: "today" | "wait" | "same";
  /** false = el modelo no es de fiar aquí y no se afirma nada. */
  reliable: boolean;
  /** €/L que se ganan haciendo caso; 0 si no hay cambio claro. */
  perLiter: number;
  date: string | null;
  runDate: string;
}

export function refuelAdvice(points: ForecastPoint[], price: number, today: string): Advice | null {
  const next = points.filter((p) => p.forecast_date > today);
  if (next.length === 0) return null;
  const same: Advice = { action: "same", reliable: true, perLiter: 0, date: null, runDate: next[0].run_date };
  if (!next.every((p) => p.fiable)) return { ...same, reliable: false };

  const low = next.reduce((a, b) => (b.precio_predicho < a.precio_predicho ? b : a));
  if (price - low.precio_predicho >= MIN_CHANGE - 1e-9) {
    return { ...same, action: "wait", perLiter: price - low.precio_predicho, date: low.forecast_date };
  }
  const high = next.reduce((a, b) => (b.precio_predicho > a.precio_predicho ? b : a));
  if (high.precio_predicho - price >= MIN_CHANGE - 1e-9) {
    return { ...same, action: "today", perLiter: high.precio_predicho - price, date: high.forecast_date };
  }
  return same;
}
