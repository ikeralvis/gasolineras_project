import { describe, it, expect } from 'vitest';
import {
  buildRefuelsCsv,
  consumoReal,
  csvCell,
  litrosFromImporte,
  parseDecimal,
  resumenMensual,
  todayInMadrid,
  ultimosMeses,
  type Repostaje,
} from './refuels';

const base = (over: Partial<Repostaje>): Repostaje => ({
  id: 1,
  fecha: '2026-03-01',
  combustible: 'g95',
  litros: 40,
  precio_litro: 1.5,
  km: null,
  lleno: true,
  ideess: null,
  estacion: null,
  mediana_zona: null,
  ...over,
});

describe('consumoReal', () => {
  it('suma los litros del parcial intermedio entre dos depósitos llenos', () => {
    const r = [
      base({ id: 1, fecha: '2026-03-01', km: 0, litros: 40, lleno: true }),
      base({ id: 2, fecha: '2026-03-05', km: 300, litros: 10, lleno: false }),
      base({ id: 3, fecha: '2026-03-10', km: 500, litros: 20, lleno: true }),
    ];
    // (10 + 20) L en 500 km = 6,0 L/100 km
    expect(consumoReal(r)).toBe(6);
  });

  it('descarta el tramo si falta el km de un extremo', () => {
    const r = [
      base({ id: 1, fecha: '2026-03-01', km: null, litros: 40, lleno: true }),
      base({ id: 2, fecha: '2026-03-10', km: 500, litros: 30, lleno: true }),
    ];
    expect(consumoReal(r)).toBeNull();
  });

  it('descarta todos los tramos si un depósito intermedio no tiene km', () => {
    const r = [
      base({ id: 1, fecha: '2026-03-01', km: 0, litros: 40, lleno: true }),
      base({ id: 2, fecha: '2026-03-05', km: null, litros: 30, lleno: true }),
      base({ id: 3, fecha: '2026-03-10', km: 1000, litros: 50, lleno: true }),
    ];
    // 1->2 y 2->3 pasan por el depósito sin km: ninguno vale
    expect(consumoReal(r)).toBeNull();
  });
});

describe('resumenMensual y ahorro', () => {
  it('calcula euros, litros, precio medio y ahorro frente a la zona', () => {
    const r = [
      base({ id: 1, fecha: '2026-03-02', litros: 10, precio_litro: 1.5, mediana_zona: 1.6 }),
      base({ id: 2, fecha: '2026-03-20', litros: 30, precio_litro: 1.7, mediana_zona: null }),
      base({ id: 3, fecha: '2026-02-20', litros: 20, precio_litro: 1.4 }),
    ];
    const [marzo, febrero] = resumenMensual(r);
    expect(marzo.mes).toBe('2026-03');
    expect(marzo.euros).toBe(66);
    expect(marzo.litros).toBe(40);
    expect(marzo.precioMedio).toBe(1.65);
    expect(marzo.ahorro).toBe(1);
    expect(febrero.euros).toBe(28);
  });

  it('ultimosMeses devuelve 6 meses hasta el actual con ceros', () => {
    const meses = ultimosMeses([base({ fecha: '2026-03-02' })], '2026-03-23', 6);
    expect(meses.map((m) => m.mes)).toEqual(['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03']);
    expect(meses[0].euros).toBe(0);
    expect(meses[5].euros).toBe(60);
  });
});

describe('importes y decimales', () => {
  it('calcula litros desde importe', () => {
    expect(litrosFromImporte(30, 1.5)).toBe(20);
    expect(litrosFromImporte(0, 1.5)).toBeNull();
  });

  it('acepta coma decimal', () => {
    expect(parseDecimal('1,459')).toBe(1.459);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });

  it('usa la fecha de Europe/Madrid', () => {
    // 23:30 UTC del 31-dic es ya 1-ene en Madrid
    expect(todayInMadrid(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });
});

describe('CSV', () => {
  it('neutraliza celdas que empiezan por = + - @ y escapa separadores', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-2')).toBe("'-2");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('Repsol; "centro"')).toBe('"Repsol; ""centro"""');
    expect(csvCell(null)).toBe('');
  });

  it('exporta una fila por repostaje con cabecera', () => {
    const csv = buildRefuelsCsv([base({ estacion: '=Repsol', litros: 20.5, precio_litro: 1.5, km: 1000 })]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('fecha;combustible;litros;precio_litro;importe;km;lleno;estacion;ideess;mediana_zona');
    expect(lines[1]).toBe("2026-03-01;g95;20,5;1,5;30,75;1000;si;'=Repsol;;");
  });
});
