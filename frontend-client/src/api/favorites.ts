import { apiFetchJson } from './http';

/** Cambio de precio respecto a ayer por combustible (null si no hay dato). */
export interface CambioAyer {
  g95: number | null;
  g98: number | null;
  diesel: number | null;
  dieselPlus: number | null;
}

export interface GasolineraLote {
  IDEESS: string;
  Rótulo: string;
  Municipio: string;
  Provincia: string;
  Latitud: number | string;
  Longitud: number | string;
  cambio_ayer?: CambioAyer | null;
  [campo: string]: string | number | CambioAyer | null | undefined;
}

/** Una sola petición para todas las favoritas. */
export async function fetchGasolinerasLote(ids: string[]): Promise<GasolineraLote[]> {
  const data = await apiFetchJson<{ gasolineras: GasolineraLote[] }>(
    `/api/gasolineras/lote?ids=${ids.map(encodeURIComponent).join(',')}`
  );
  return data.gasolineras;
}
