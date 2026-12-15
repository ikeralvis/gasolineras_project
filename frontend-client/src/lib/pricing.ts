export interface MemberBenefit {
  /** Descuento fijo en céntimos por litro. */
  descuentoCentLitro: number;
  /** Porcentaje que vuelve como saldo (p. ej. 2 %). */
  saldoPct: number;
}

/**
 * Precio real por litro para un socio: primero se resta el descuento fijo y después el
 * porcentaje que se recupera en saldo. Sin beneficios devuelve el mismo precio.
 */
export function effectivePrice(price: number | null, benefit: MemberBenefit | null | undefined): number | null {
  if (price === null) return null;
  if (!benefit) return price;
  const afterDiscount = price - Math.max(0, benefit.descuentoCentLitro) / 100;
  const afterCashback = afterDiscount * (1 - Math.max(0, benefit.saldoPct) / 100);
  return Math.max(0, Math.round(afterCashback * 1000) / 1000);
}

export function hasBenefit(benefit: MemberBenefit | null | undefined): benefit is MemberBenefit {
  return !!benefit && (benefit.descuentoCentLitro > 0 || benefit.saldoPct > 0);
}
