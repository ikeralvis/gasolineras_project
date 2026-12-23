import { useTranslation } from "react-i18next";
import { formatPrice } from "../../lib/stations";
import {
  ahorroTotal,
  consumoReal,
  todayInMadrid,
  ultimosMeses,
  type MesResumen,
  type Repostaje,
} from "../../lib/refuels";
import type { RepostajesEstado } from "../../hooks/useRepostajes";
import { UnavailableNotice } from "./ProfileCard";

interface Props {
  repostajes: Repostaje[];
  estado: RepostajesEstado;
}

/** Gasto del mes actual, consumo real, ahorro frente a la zona y barras de los últimos 6 meses. */
export default function SpendingSection({ repostajes, estado }: Readonly<Props>) {
  const { t, i18n } = useTranslation();

  if (estado === "unavailable") return <UnavailableNotice />;
  if (estado === "loading") return <p className="py-6 text-center text-sm text-fg-muted">{t("profile.loading")}</p>;
  if (estado === "error") return <p role="alert" className="text-sm text-red-700">{t("profile.refuel.loadError")}</p>;
  if (repostajes.length === 0) return <p className="text-sm text-fg-muted">{t("profile.spending.empty")}</p>;

  const meses = ultimosMeses(repostajes, todayInMadrid(), 6);
  const actual = meses[meses.length - 1];
  const maximo = Math.max(...meses.map((m) => m.euros), 1);
  const consumo = consumoReal(repostajes);
  const ahorro = ahorroTotal(repostajes);

  const euros = (n: number) => n.toLocaleString(i18n.language, { style: "currency", currency: "EUR" });
  const nombreMes = (mes: string) => {
    const [y, m] = mes.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(i18n.language, { month: "short", timeZone: "UTC" });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-(--color-primary) p-4 text-white">
        <p className="text-xs font-semibold uppercase tracking-wide text-white/80">{t("profile.spending.thisMonth")}</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums">{euros(actual.euros)}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <Dato etiqueta={t("profile.spending.liters")} valor={`${actual.litros.toLocaleString(i18n.language)} L`} />
          <Dato etiqueta={t("profile.spending.avgPrice")} valor={actual.precioMedio === null ? "—" : `${formatPrice(actual.precioMedio)} €/L`} />
          <Dato etiqueta={t("profile.spending.refuels")} valor={String(actual.repostajes)} />
        </dl>
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <Tarjeta
          etiqueta={t("profile.spending.realConsumption")}
          valor={consumo === null ? "—" : `${consumo.toLocaleString(i18n.language)} L/100 km`}
          nota={consumo === null ? t("profile.spending.consumptionHint") : undefined}
        />
        <Tarjeta
          etiqueta={t("profile.spending.savings")}
          valor={ahorro === null ? "—" : euros(ahorro)}
          nota={ahorro === null ? t("profile.spending.savingsHint") : undefined}
        />
      </dl>

      <div>
        <h3 className="mb-2 text-sm font-bold text-fg">{t("profile.spending.last6")}</h3>
        <ul className="space-y-2">
          {meses.map((m: MesResumen) => (
            <li key={m.mes} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 text-xs">
              <span className="font-semibold capitalize text-fg-2">{nombreMes(m.mes)}</span>
              <span className="h-3 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-(--color-primary)"
                  style={{ width: `${(m.euros / maximo) * 100}%` }}
                />
              </span>
              <span className="tabular-nums text-fg-muted">{euros(m.euros)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Dato({ etiqueta, valor }: Readonly<{ etiqueta: string; valor: string }>) {
  return (
    <div className="rounded-xl bg-surface/15 px-2 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-white/70">{etiqueta}</dt>
      <dd className="mt-0.5 font-bold tabular-nums">{valor}</dd>
    </div>
  );
}

function Tarjeta({ etiqueta, valor, nota }: Readonly<{ etiqueta: string; valor: string; nota?: string }>) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3">
      <dt className="text-xs text-fg-muted">{etiqueta}</dt>
      <dd className="mt-1 text-base font-bold tabular-nums text-fg">{valor}</dd>
      {nota && <p className="mt-1 text-[11px] text-fg-muted">{nota}</p>}
    </div>
  );
}
