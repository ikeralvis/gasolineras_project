import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchPriceComparison, type PriceComparisonData } from "../api/comparison";
import type { FuelId } from "../lib/stations";

/** Puesto y diferencia frente a la mediana de la zona. Sin datos o con error no pinta nada. */
export default function PriceComparison({ ideess, fuel, radioKm = 5 }: Readonly<{ ideess: string; fuel: FuelId; radioKm?: number }>) {
  const { t } = useTranslation();
  const [data, setData] = useState<PriceComparisonData | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    void fetchPriceComparison(ideess, fuel, radioKm).then((result) => {
      if (!cancelled) setData(result);
    });
    return () => {
      cancelled = true;
    };
  }, [ideess, fuel, radioKm]);

  if (!data) return null;

  const { puesto, muestra, diferencia_mediana: diff } = data;
  const km = data.radio_km;
  // Un céntimo = 0,01 €/L; por debajo de medio céntimo se considera igual a la mediana.
  const cents = diff === null ? 0 : Math.abs(diff) * 100;
  let diffText: string | null = null;
  if (diff !== null) {
    if (cents < 0.05) diffText = t("comparison.atMedian");
    else if (diff > 0) diffText = t("comparison.aboveMedian", { cents: cents.toFixed(1).replace(".", ",") });
    else diffText = t("comparison.belowMedian", { cents: cents.toFixed(1).replace(".", ",") });
  }

  return (
    <section aria-label={t("comparison.title")} className="rounded-2xl bg-white/80 p-3 ring-1 ring-slate-200">
      <h3 className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t("comparison.title")}</h3>
      <p className="text-sm font-bold text-slate-900">
        {puesto === null
          ? t("comparison.tooFew", { km })
          : t("comparison.rank", { position: puesto, total: muestra, km })}
      </p>
      {diffText && <p className="mt-0.5 text-sm text-slate-600">{diffText}</p>}
    </section>
  );
}
