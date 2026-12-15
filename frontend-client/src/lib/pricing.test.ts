import { describe, it, expect } from 'vitest';
import { effectivePrice, hasBenefit } from './pricing';

describe('effectivePrice', () => {
  it('sin beneficio devuelve el precio de surtidor', () => {
    expect(effectivePrice(1.5, null)).toBe(1.5);
    expect(effectivePrice(null, { descuentoCentLitro: 5, saldoPct: 2 })).toBeNull();
  });

  it('aplica el descuento fijo', () => {
    expect(effectivePrice(1.5, { descuentoCentLitro: 5, saldoPct: 0 })).toBe(1.45);
  });

  it('aplica el 2 % de saldo', () => {
    expect(effectivePrice(1.5, { descuentoCentLitro: 0, saldoPct: 2 })).toBe(1.47);
  });

  it('combina descuento y saldo y redondea a milésimas', () => {
    expect(effectivePrice(1.459, { descuentoCentLitro: 3, saldoPct: 2 })).toBe(1.4);
  });

  it('hasBenefit distingue socio con ventaja de socio sin ella', () => {
    expect(hasBenefit({ descuentoCentLitro: 0, saldoPct: 0 })).toBe(false);
    expect(hasBenefit({ descuentoCentLitro: 0, saldoPct: 2 })).toBe(true);
  });
});
