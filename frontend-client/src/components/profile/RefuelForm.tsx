import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { fetchPriceComparison } from "../../api/comparison";
import { FUELS, type FuelId } from "../../lib/stations";
import {
  importeFromLitros,
  litrosFromImporte,
  parseDecimal,
  todayInMadrid,
  type NuevoRepostaje,
} from "../../lib/refuels";

export interface RefuelPrefill {
  ideess?: string;
  estacion?: string;
  fuel?: FuelId;
  precio?: string;
}

interface Props {
  prefill: RefuelPrefill;
  defaultFuel: FuelId;
  onSave: (repostaje: NuevoRepostaje) => Promise<void>;
}

const inputClass =
  "mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-fg tabular-nums focus:border-(--color-primary) focus:outline-none focus-visible:ring-2 focus-visible:ring-(--color-primary)";

const formatNumber = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

/** Formulario de repostaje: litros o importe, y el otro campo se calcula con el precio. */
export default function RefuelForm({ prefill, defaultFuel, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const uid = useId();
  const [fecha, setFecha] = useState(todayInMadrid());
  const [combustible, setCombustible] = useState<FuelId>(prefill.fuel ?? defaultFuel);
  const [precio, setPrecio] = useState(prefill.precio?.replace(".", ",") ?? "");
  const [litros, setLitros] = useState("");
  const [importe, setImporte] = useState("");
  const [origen, setOrigen] = useState<"litros" | "importe">("litros");
  const [km, setKm] = useState("");
  const [lleno, setLleno] = useState(true);
  const [estacion, setEstacion] = useState(prefill.estacion ?? "");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [guardando, setGuardando] = useState(false);

  const alCambiarPrecio = (valor: string) => {
    setPrecio(valor);
    const p = parseDecimal(valor);
    if (origen === "litros") setImporte(formatNumber(importeFromLitros(parseDecimal(litros) ?? 0, p ?? 0)));
    else setLitros(formatNumber(litrosFromImporte(parseDecimal(importe) ?? 0, p ?? 0)));
  };

  const alCambiarLitros = (valor: string) => {
    setLitros(valor);
    setOrigen("litros");
    setImporte(formatNumber(importeFromLitros(parseDecimal(valor) ?? 0, parseDecimal(precio) ?? 0)));
  };

  const alCambiarImporte = (valor: string) => {
    setImporte(valor);
    setOrigen("importe");
    setLitros(formatNumber(litrosFromImporte(parseDecimal(valor) ?? 0, parseDecimal(precio) ?? 0)));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setOk("");
    const p = parseDecimal(precio);
    const l = parseDecimal(litros);
    const kmNum = km.trim() === "" ? null : parseDecimal(km);
    if (p === null || p <= 0) return setError(t("profile.refuel.priceInvalid"));
    if (l === null || l <= 0) return setError(t("profile.refuel.amountInvalid"));
    if (km.trim() !== "" && (kmNum === null || kmNum < 0 || !Number.isInteger(kmNum))) {
      return setError(t("profile.refuel.kmInvalid"));
    }

    setGuardando(true);
    try {
      // La comparación es opcional: si falla o no hay mediana, el repostaje se guarda igual.
      const mediana = prefill.ideess
        ? (await fetchPriceComparison(prefill.ideess, combustible))?.mediana ?? undefined
        : undefined;
      await onSave({
        fecha,
        combustible,
        litros: l,
        precio_litro: p,
        km: kmNum,
        lleno,
        ideess: prefill.ideess ?? null,
        estacion: estacion.trim() || null,
        mediana_zona: mediana,
      });
      setLitros("");
      setImporte("");
      setKm("");
      setOk(t("profile.refuel.saved"));
    } catch {
      setError(t("profile.refuel.saveError"));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3" aria-labelledby={`${uid}-titulo`}>
      <h3 id={`${uid}-titulo`} className="text-sm font-bold text-fg">
        {t("profile.refuel.add")}
      </h3>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {ok && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {ok}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${uid}-fecha`} className="block text-xs font-medium text-fg-2">{t("profile.refuel.date")}</label>
          <input id={`${uid}-fecha`} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor={`${uid}-combustible`} className="block text-xs font-medium text-fg-2">{t("profile.refuel.fuel")}</label>
          <select id={`${uid}-combustible`} value={combustible} onChange={(e) => setCombustible(e.target.value as FuelId)} className={inputClass}>
            {FUELS.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${uid}-precio`} className="block text-xs font-medium text-fg-2">{t("profile.refuel.price")}</label>
          <input id={`${uid}-precio`} type="text" inputMode="decimal" value={precio} onChange={(e) => alCambiarPrecio(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor={`${uid}-litros`} className="block text-xs font-medium text-fg-2">{t("profile.refuel.liters")}</label>
          <input id={`${uid}-litros`} type="text" inputMode="decimal" value={litros} onChange={(e) => alCambiarLitros(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor={`${uid}-importe`} className="block text-xs font-medium text-fg-2">{t("profile.refuel.amount")}</label>
          <input id={`${uid}-importe`} type="text" inputMode="decimal" value={importe} onChange={(e) => alCambiarImporte(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor={`${uid}-km`} className="block text-xs font-medium text-fg-2">{t("profile.refuel.km")}</label>
          <input id={`${uid}-km`} type="text" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} className={inputClass} />
        </div>
      </div>

      <div>
        <label htmlFor={`${uid}-estacion`} className="block text-xs font-medium text-fg-2">{t("profile.refuel.station")}</label>
        <input id={`${uid}-estacion`} type="text" value={estacion} onChange={(e) => setEstacion(e.target.value)} maxLength={120} className={inputClass} />
      </div>

      <label className="flex min-h-11 items-center gap-2 text-sm text-fg-2">
        <input type="checkbox" checked={lleno} onChange={(e) => setLleno(e.target.checked)} className="h-5 w-5 accent-(--color-primary)" />
        {t("profile.refuel.full")}
      </label>

      <button
        type="submit"
        disabled={guardando}
        className="flex min-h-11 w-full items-center justify-center rounded-xl bg-(--color-primary) px-4 text-sm font-semibold text-white disabled:opacity-50"
      >
        {guardando ? t("profile.refuel.saving") : t("profile.refuel.save")}
      </button>
    </form>
  );
}
