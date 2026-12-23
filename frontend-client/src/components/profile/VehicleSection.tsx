import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { getVehiculo, GarageUnavailableError, saveVehiculo, type Vehiculo } from "../../api/garage";
import { parseDecimal } from "../../lib/refuels";
import { UnavailableNotice } from "./ProfileCard";

interface Props {
  modelo: string;
  guardando: boolean;
  onGuardarModelo: (modelo: string) => Promise<void>;
}

const inputClass =
  "mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-fg tabular-nums focus:border-(--color-primary) focus:outline-none focus-visible:ring-2 focus-visible:ring-(--color-primary)";

/** Modelo del coche (perfil) y depósito y consumo (API de vehículo). */
export default function VehicleSection({ modelo, guardando, onGuardarModelo }: Readonly<Props>) {
  const { t } = useTranslation();
  const uid = useId();
  const [modeloDraft, setModeloDraft] = useState(modelo);
  const [estado, setEstado] = useState<"loading" | "ready" | "unavailable" | "error">("loading");
  const [deposito, setDeposito] = useState("");
  const [consumo, setConsumo] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [guardandoTanque, setGuardandoTanque] = useState(false);

  useEffect(() => {
    getVehiculo()
      .then((v: Vehiculo) => {
        setDeposito(v.deposito_litros === null ? "" : String(v.deposito_litros).replace(".", ","));
        setConsumo(v.consumo_l100 === null ? "" : String(v.consumo_l100).replace(".", ","));
        setEstado("ready");
      })
      .catch((err) => setEstado(err instanceof GarageUnavailableError ? "unavailable" : "error"));
  }, []);

  useEffect(() => setModeloDraft(modelo), [modelo]);

  const handleModelo = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setOk("");
    if (!modeloDraft.trim()) return setError(t("profile.vehicleModelRequired"));
    await onGuardarModelo(modeloDraft.trim());
  };

  const handleTanque = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setOk("");
    const litros = deposito.trim() === "" ? null : parseDecimal(deposito);
    const l100 = consumo.trim() === "" ? null : parseDecimal(consumo);
    if (deposito.trim() !== "" && (litros === null || litros < 5 || litros > 200)) return setError(t("profile.garage.tankInvalid"));
    if (consumo.trim() !== "" && (l100 === null || l100 < 1 || l100 > 40)) return setError(t("profile.garage.consumptionInvalid"));

    setGuardandoTanque(true);
    try {
      await saveVehiculo({ deposito_litros: litros, consumo_l100: l100 });
      setOk(t("profile.garage.saved"));
    } catch (err) {
      setError(err instanceof GarageUnavailableError ? t("profile.unavailable") : t("profile.garage.saveError"));
    } finally {
      setGuardandoTanque(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleModelo} noValidate className="space-y-3">
        <div>
          <label htmlFor={`${uid}-modelo`} className="block text-sm font-medium text-fg-2">{t("profile.vehicleModel")}</label>
          <input
            id={`${uid}-modelo`}
            type="text"
            value={modeloDraft}
            onChange={(e) => setModeloDraft(e.target.value)}
            placeholder={t("profile.vehicleModelPlaceholder")}
            className={inputClass}
          />
        </div>
        <button
          type="submit"
          disabled={guardando}
          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-(--color-primary) px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {guardando ? t("profile.saving") : t("profile.garage.saveModel")}
        </button>
      </form>

      <div className="border-t border-line pt-5">
        <h3 className="text-sm font-bold text-fg">{t("profile.garage.dataTitle")}</h3>
        {estado === "loading" && <p className="mt-2 text-sm text-fg-muted">{t("profile.loading")}</p>}
        {estado === "unavailable" && <div className="mt-2"><UnavailableNotice /></div>}
        {estado === "error" && <p role="alert" className="mt-2 text-sm text-red-700">{t("profile.garage.loadError")}</p>}
        {estado === "ready" && (
          <form onSubmit={handleTanque} noValidate className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${uid}-deposito`} className="block text-xs font-medium text-fg-2">{t("profile.garage.tank")}</label>
                <input id={`${uid}-deposito`} type="text" inputMode="decimal" value={deposito} onChange={(e) => setDeposito(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`${uid}-consumo`} className="block text-xs font-medium text-fg-2">{t("profile.garage.consumption")}</label>
                <input id={`${uid}-consumo`} type="text" inputMode="decimal" value={consumo} onChange={(e) => setConsumo(e.target.value)} className={inputClass} />
              </div>
            </div>
            <p className="text-xs text-fg-muted">{t("profile.garage.hint")}</p>
            <button
              type="submit"
              disabled={guardandoTanque}
              className="flex min-h-11 w-full items-center justify-center rounded-xl border border-line px-4 text-sm font-semibold text-fg-2 disabled:opacity-50"
            >
              {guardandoTanque ? t("profile.saving") : t("profile.garage.saveData")}
            </button>
          </form>
        )}
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {ok && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{ok}</p>}
    </div>
  );
}
