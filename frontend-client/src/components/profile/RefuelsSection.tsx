import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FUELS, formatPrice, type FuelId } from "../../lib/stations";
import { buildRefuelsCsv, round2, todayInMadrid, type NuevoRepostaje, type Repostaje } from "../../lib/refuels";
import type { RepostajesEstado } from "../../hooks/useRepostajes";
import RefuelForm, { type RefuelPrefill } from "./RefuelForm";
import { UnavailableNotice } from "./ProfileCard";

interface Props {
  repostajes: Repostaje[];
  estado: RepostajesEstado;
  defaultFuel: FuelId;
  prefill: RefuelPrefill | null;
  anadir: (repostaje: NuevoRepostaje) => Promise<void>;
  borrar: (id: number) => Promise<void>;
}

const etiquetaCombustible = (id: FuelId) => FUELS.find((f) => f.id === id)?.label ?? id;

/** Registro de repostajes: formulario, historial con borrado y exportación CSV. */
export default function RefuelsSection({ repostajes, estado, defaultFuel, prefill, anadir, borrar }: Readonly<Props>) {
  const { t, i18n } = useTranslation();
  const [error, setError] = useState("");

  if (estado === "unavailable") return <UnavailableNotice />;
  if (estado === "loading") return <p className="py-6 text-center text-sm text-fg-muted">{t("profile.loading")}</p>;
  if (estado === "error") return <p role="alert" className="text-sm text-red-700">{t("profile.refuel.loadError")}</p>;

  const handleDelete = async (id: number) => {
    if (!globalThis.confirm(t("profile.refuel.deleteConfirm"))) return;
    setError("");
    try {
      await borrar(id);
    } catch {
      setError(t("profile.refuel.deleteError"));
    }
  };

  const exportarCsv = () => {
    const blob = new Blob(["\uFEFF" + buildRefuelsCsv(repostajes)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `repostajes-${todayInMadrid()}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  };

  const formatEuros = (n: number) => n.toLocaleString(i18n.language, { style: "currency", currency: "EUR" });

  return (
    <div className="space-y-5">
      {estado === "ready" && (
        <RefuelForm key={prefill ? `${prefill.ideess}-${prefill.precio}` : "manual"} prefill={prefill ?? {}} defaultFuel={defaultFuel} onSave={anadir} />
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-fg">{t("profile.refuel.history")}</h3>
          {repostajes.length > 0 && (
            <button
              type="button"
              onClick={exportarCsv}
              className="min-h-11 rounded-xl border border-line px-3 text-xs font-semibold text-fg-2 hover:bg-surface-2"
            >
              {t("profile.refuel.exportCsv")}
            </button>
          )}
        </div>

        {repostajes.length === 0 ? (
          <p className="text-sm text-fg-muted">{t("profile.refuel.empty")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {repostajes.map((r) => {
              const total = round2(r.litros * r.precio_litro);
              const ahorro = r.mediana_zona === null ? null : round2((r.mediana_zona - r.precio_litro) * r.litros);
              return (
                <li key={r.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-fg">
                      {r.fecha} · {etiquetaCombustible(r.combustible)} · {r.litros.toLocaleString(i18n.language, { maximumFractionDigits: 2 })} L
                    </p>
                    <p className="text-xs text-fg-muted tabular-nums">
                      {formatPrice(r.precio_litro)} €/L · {formatEuros(total)}
                      {r.km !== null && ` · ${r.km} km`}
                      {!r.lleno && ` · ${t("profile.refuel.partial")}`}
                    </p>
                    {r.estacion && <p className="truncate text-xs text-fg-muted">{r.estacion}</p>}
                    {ahorro !== null && (
                      <p className={`text-xs font-semibold ${ahorro >= 0 ? "text-(--tg-cheap)" : "text-(--tg-high)"}`}>
                        {ahorro >= 0 ? "▼" : "▲"} {formatEuros(Math.abs(ahorro))} {t("profile.refuel.vsZone")}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    aria-label={`${t("profile.refuel.delete")} ${r.fecha}`}
                    className="min-h-11 min-w-11 shrink-0 rounded-xl px-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    {t("profile.refuel.delete")}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
