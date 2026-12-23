import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuScale, LuX } from "react-icons/lu";
import { fetchGasolinerasLote, type GasolineraLote } from "../api/favorites";
import { useLocationContext } from "../contexts/LocationContext";
import { MAX_COMPARE, useCompare } from "../hooks/useCompare";
import { useTank } from "../hooks/useTank";
import { fillCost } from "../lib/compare";
import { readSavedFuel } from "../lib/filterParams";
import { FUELS, distanceKm, formatDistance, formatPrice, getFuel, parsePrice, type FuelId } from "../lib/stations";

export default function Comparar() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const compare = useCompare();
  const { location } = useLocationContext();
  const { liters, consumption } = useTank();
  const [fuel, setFuel] = useState<FuelId>(readSavedFuel);
  const [stations, setStations] = useState<GasolineraLote[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  // Un enlace compartido (?ids=) manda sobre lo guardado en este dispositivo.
  const shared = (params.get("ids") ?? "").split(",").filter((id) => /^\d+$/.test(id)).slice(0, MAX_COMPARE);
  const key = (shared.length > 0 ? shared : compare.ids).join(",");

  useEffect(() => {
    if (!key) {
      setStations([]);
      setState("ready");
      return;
    }
    let cancelled = false;
    fetchGasolinerasLote(key.split(","))
      .then((data) => {
        if (cancelled) return;
        setStations(data);
        setState("ready");
      })
      .catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [key]);

  const remove = (id: string) => {
    compare.remove(id);
    if (shared.length > 0) setParams({ ids: shared.filter((x) => x !== id).join(",") }, { replace: true });
  };

  const rows = stations
    .filter((g) => key.split(",").includes(String(g.IDEESS)))
    .map((g) => {
      const price = parsePrice(g[getFuel(fuel).field]);
      const distance = location ? distanceKm(location.lat, location.lon, Number(g.Latitud), Number(g.Longitud)) : null;
      const cost = fillCost({ id: String(g.IDEESS), price, distanceKm: distance }, liters, consumption);
      return { g, id: String(g.IDEESS), price, distance, cost, change: g.cambio_ayer?.[fuel] ?? null };
    })
    .sort((a, b) => (a.cost?.total ?? Infinity) - (b.cost?.total ?? Infinity));
  const best = rows[0]?.cost;
  const euros = (n: number) => n.toLocaleString(i18n.language, { style: "currency", currency: "EUR" });

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-5 md:py-8">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-fg">{t("compare.title")}</h1>
        <p className="text-sm text-fg-muted">{t(location ? "compare.subtitle" : "compare.noLocation", { liters, consumption: consumption.toLocaleString(i18n.language) })}</p>
      </header>

      <div role="radiogroup" aria-label={t("explore.fuelType")} className="flex gap-1 rounded-2xl bg-surface-3 p-1 md:max-w-sm">
        {FUELS.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={f.id === fuel} onClick={() => setFuel(f.id)}
            className={`tg-press min-h-11 flex-1 rounded-xl text-[13px] font-bold ${f.id === fuel ? "bg-surface text-(--color-primary) shadow-sm" : "text-fg-muted"}`}>
            {f.label}
          </button>
        ))}
      </div>

      {state === "loading" && <div className="h-48 animate-pulse rounded-2xl bg-surface-3" aria-busy="true" />}
      {state === "error" && <p role="alert" className="rounded-2xl bg-surface p-5 text-center text-sm text-fg-2 ring-1 ring-line">{t("compare.error")}</p>}
      {state === "ready" && rows.length < 2 && (
        <div className="px-4 py-10 text-center">
          <LuScale className="mx-auto h-10 w-10 text-fg-muted" aria-hidden="true" />
          <p className="mx-auto mt-3 max-w-xs text-fg-2">{t("compare.empty")}</p>
          <Link to="/favoritos" className="tg-press mt-5 inline-flex min-h-11 items-center rounded-xl bg-(--color-primary) px-6 text-sm font-semibold text-white">
            {t("compare.goFavorites")}
          </Link>
        </div>
      )}

      {state === "ready" && rows.length > 0 && (
        <ul className="grid list-none gap-3 p-0 md:grid-cols-3">
          {rows.map(({ g, id, price, distance, cost, change }, index) => {
            const winner = index === 0 && rows.length > 1 && cost !== null;
            return (
              <li key={id} className={`rounded-2xl bg-surface p-4 ${winner ? "ring-2 ring-(--color-primary)" : "ring-1 ring-line"}`}>
                <div className="flex items-start gap-2">
                  <Link to={`/gasolinera/${id}`} className="min-h-11 min-w-0 flex-1">
                    <span className="block truncate text-base font-extrabold text-fg">{g["Rótulo"]}</span>
                    <span className="block truncate text-xs text-fg-muted">{[g.Municipio, distance === null ? "" : formatDistance(distance)].filter(Boolean).join(" · ")}</span>
                  </Link>
                  <button type="button" onClick={() => remove(id)} aria-label={`${t("compare.remove")} ${g["Rótulo"]}`} className="tg-press -mr-2 -mt-2 grid h-11 w-11 place-items-center rounded-full text-fg-muted">
                    <LuX className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {winner && <p className="text-xs font-bold text-(--color-primary)">{t("compare.best")}</p>}
                <p className="mt-2 text-3xl font-extrabold tabular-nums text-fg">
                  {formatPrice(price)} <span className="text-sm font-semibold text-fg-muted">€/L</span>
                </p>
                {cost && (
                  <dl className="mt-3 space-y-1 text-sm">
                    <Row label={t("compare.tank")} value={euros(cost.tank)} />
                    {distance !== null && <Row label={t("compare.trip")} value={euros(cost.trip)} />}
                    <Row strong label={t("compare.total")} value={euros(cost.total)} />
                    {best && index > 0 && <Row label={t("compare.difference")} value={`+${euros(cost.total - best.total)}`} />}
                    {change !== null && change !== 0 && (
                      <Row label={t("compare.change")} value={`${change < 0 ? "▼" : "▲"} ${(Math.abs(change) * 100).toLocaleString(i18n.language, { maximumFractionDigits: 1 })} cts`} />
                    )}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Row({ label, value, strong = false }: Readonly<{ label: string; value: string; strong?: boolean }>) {
  return (
    <div className={`flex justify-between gap-2 ${strong ? "border-t border-line pt-1 font-extrabold text-fg" : "text-fg-muted"}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
