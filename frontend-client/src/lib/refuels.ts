import type { FuelId } from "./stations";

/** Repostaje tal como lo devuelve /api/usuarios/repostajes. */
export interface Repostaje {
  id: number;
  fecha: string;
  combustible: FuelId;
  litros: number;
  precio_litro: number;
  km: number | null;
  lleno: boolean;
  ideess: string | null;
  estacion: string | null;
  mediana_zona: number | null;
}

/** Lo que se envía al crear; sin mediana se omite y el servidor la deja vacía. */
export type NuevoRepostaje = Omit<Repostaje, "id" | "mediana_zona"> & { mediana_zona?: number | null };

export interface MesResumen {
  /** "YYYY-MM" */
  mes: string;
  euros: number;
  litros: number;
  /** Media ponderada por litros; null sin litros. */
  precioMedio: number | null;
  /** Suma de (mediana de zona - precio) * litros, solo de repostajes con mediana. */
  ahorro: number;
  repostajes: number;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Fecha de hoy "YYYY-MM-DD" en la zona de negocio (Europe/Madrid). */
export function todayInMadrid(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Litros a partir de un importe en euros y un precio por litro; null si no son válidos. */
export function litrosFromImporte(importe: number, precio: number): number | null {
  if (!(importe > 0) || !(precio > 0)) return null;
  return round2(importe / precio);
}

/** Importe en euros a partir de litros y precio por litro; null si no son válidos. */
export function importeFromLitros(litros: number, precio: number): number | null {
  if (!(litros > 0) || !(precio > 0)) return null;
  return round2(litros * precio);
}

/** Acepta "1,459" y "1.459". Null si no es un número finito. */
export function parseDecimal(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function resumenMensual(repostajes: Repostaje[]): MesResumen[] {
  const porMes = new Map<string, MesResumen>();
  for (const r of repostajes) {
    const mes = r.fecha.slice(0, 7);
    const acc = porMes.get(mes) ?? { mes, euros: 0, litros: 0, precioMedio: null, ahorro: 0, repostajes: 0 };
    acc.euros += r.litros * r.precio_litro;
    acc.litros += r.litros;
    acc.repostajes += 1;
    if (r.mediana_zona !== null) acc.ahorro += (r.mediana_zona - r.precio_litro) * r.litros;
    porMes.set(mes, acc);
  }
  return [...porMes.values()]
    .map((m) => ({
      ...m,
      euros: round2(m.euros),
      litros: round2(m.litros),
      ahorro: round2(m.ahorro),
      precioMedio: m.litros > 0 ? round2(m.euros / m.litros) : null,
    }))
    .sort((a, b) => (a.mes < b.mes ? 1 : -1));
}

/** Los últimos `n` meses hasta el de `hoy` (YYYY-MM-DD), del más antiguo al actual; los vacíos salen a cero. */
export function ultimosMeses(repostajes: Repostaje[], hoy: string, n = 6): MesResumen[] {
  const porMes = new Map(resumenMensual(repostajes).map((m) => [m.mes, m]));
  const year = Number(hoy.slice(0, 4));
  const month = Number(hoy.slice(5, 7));
  const meses: MesResumen[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    const mes = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    meses.push(porMes.get(mes) ?? { mes, euros: 0, litros: 0, precioMedio: null, ahorro: 0, repostajes: 0 });
  }
  return meses;
}

/**
 * Consumo real (L/100 km) entre dos depósitos llenos consecutivos con km en ambos.
 * Los litros son los de los repostajes intermedios (parciales) más los del depósito final.
 * Los tramos sin km se descartan. Null si no hay ningún tramo válido.
 */
export function consumoReal(repostajes: Repostaje[]): number | null {
  const orden = [...repostajes].sort((a, b) => (a.fecha === b.fecha ? a.id - b.id : a.fecha < b.fecha ? -1 : 1));
  const llenos = orden.flatMap((r, i) => (r.lleno ? [i] : []));
  let litros = 0;
  let km = 0;
  for (let k = 1; k < llenos.length; k++) {
    const inicio = orden[llenos[k - 1]];
    const fin = orden[llenos[k]];
    if (inicio.km === null || fin.km === null) continue;
    const distancia = fin.km - inicio.km;
    if (distancia <= 0) continue;
    litros += orden.slice(llenos[k - 1] + 1, llenos[k] + 1).reduce((s, r) => s + r.litros, 0);
    km += distancia;
  }
  return km > 0 ? Math.round((litros / km) * 1000) / 10 : null;
}

/** Ahorro total frente a la mediana de la zona, en euros; null si ningún repostaje tiene mediana. */
export function ahorroTotal(repostajes: Repostaje[]): number | null {
  const con = repostajes.filter((r) => r.mediana_zona !== null);
  if (con.length === 0) return null;
  return round2(con.reduce((s, r) => s + ((r.mediana_zona ?? 0) - r.precio_litro) * r.litros, 0));
}

const FORMULA_START = /^[=+\-@\t\r]/;

/** Celda CSV: neutraliza fórmulas (= + - @) y escapa separadores, comillas y saltos de línea. */
export function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "number" ? String(value).replace(".", ",") : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildRefuelsCsv(repostajes: Repostaje[]): string {
  const cabecera = ["fecha", "combustible", "litros", "precio_litro", "importe", "km", "lleno", "estacion", "ideess", "mediana_zona"];
  const filas = repostajes.map((r) => [
    r.fecha,
    r.combustible,
    r.litros,
    r.precio_litro,
    round2(r.litros * r.precio_litro),
    r.km,
    r.lleno ? "si" : "no",
    r.estacion,
    r.ideess,
    r.mediana_zona,
  ]);
  return [cabecera, ...filas].map((fila) => fila.map(csvCell).join(";")).join("\n");
}
