import { Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import L from "leaflet";
import { LuChevronLeft, LuChevronRight, LuFuel, LuNavigation, LuShare2 } from "react-icons/lu";
import { MdLocalGasStation } from "react-icons/md";
import { getStation, getStationNeighbours } from "../api/gasolineras";
import { lazyWithRetry } from "../lib/lazyWithRetry";
import { readSavedFuel, FUEL_STORAGE_KEY } from "../lib/filterParams";
import { FUELS, distanceKm, formatDistance, formatPrice, priceOf, parsePrice, type FuelId } from "../lib/stations";
import { getBrandByRotulo } from "../data/brands";
import { useAuth } from "../contexts/AuthContext";
import { useLocationContext } from "../contexts/LocationContext";
import { useBrandPreferences } from "../hooks/useBrandPreferences";
import { useTank } from "../hooks/useTank";
import ChunkErrorBoundary from "./ChunkErrorBoundary";
import DataFreshness from "./DataFreshness";
import FavoritoButton from "./FavoritoButton";
import HorarioDisplay, { type HorarioParsed } from "./HorarioDisplay";
import PriceComparison from "./PriceComparison";
import CompareButton from "./station/CompareButton";
import RefuelAdvice from "./station/RefuelAdvice";

const HistorialPrecios = lazyWithRetry(() => import("./HistorialPrecios"));

interface Station extends Record<string, unknown> {
  IDEESS: string;
  Rótulo: string;
  Municipio: string;
  Provincia: string;
  Dirección?: string;
  Latitud: number;
  Longitud: number;
  Horario?: string;
  horario_parsed?: HorarioParsed;
  distancia_km?: number;
}

const card = "rounded-2xl bg-surface p-4 ring-1 ring-line";
const roundButton = "tg-press grid h-11 w-11 shrink-0 place-items-center rounded-full text-(--color-primary) hover:bg-surface-2";

export default function GasolineraDetalle() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { location } = useLocationContext();
  const { esMarcaFavorita, getSocio } = useBrandPreferences();
  const { liters } = useTank();
  const [station, setStation] = useState<Station | null>(null);
  const [nearby, setNearby] = useState<Station[]>([]);
  const [failed, setFailed] = useState(false);
  const [fuel, setFuel] = useState<FuelId>(readSavedFuel);
  const [shareMessage, setShareMessage] = useState("");
  // El histórico se pide solo si se abre.
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    globalThis.scrollTo?.({ top: 0 });
    let cancelled = false;
    setStation(null);
    setNearby([]);
    setFailed(false);
    getStation(id)
      .then((data) => !cancelled && setStation(data as Station))
      .catch(() => !cancelled && setFailed(true));
    getStationNeighbours(id)
      .then((data) => !cancelled && setNearby(data as Station[]))
      .catch(() => { /* la ficha funciona sin las cercanas */ });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (failed) return <p role="alert" className="p-10 text-center text-sm text-fg-muted">{t("explore.detailError")}</p>;
  if (!station) {
    return (
      <div className="mx-auto max-w-5xl space-y-3 px-4 py-6" aria-busy="true" aria-label={t("detail.loadingDetails")}>
        {[20, 40, 32].map((h) => <div key={h} className="animate-pulse rounded-2xl bg-surface-3" style={{ height: `${h * 4}px` }} />)}
      </div>
    );
  }

  const name = station["Rótulo"] || t("explore.station");
  const brand = getBrandByRotulo(station["Rótulo"]);
  const fuels = FUELS.filter((f) => priceOf(station, f.id) !== null);
  // Si no vende el combustible habitual, se enseña el primero que sí.
  const shownFuel = fuels.some((f) => f.id === fuel) ? fuel : (fuels[0]?.id ?? fuel);
  const price = priceOf(station, shownFuel);
  const dieselB = parsePrice(station["Precio Gasoleo B"]);
  const distance = location ? distanceKm(location.lat, location.lon, station.Latitud, station.Longitud) : null;
  const cheaperNearby = nearby
    .filter((g) => priceOf(g, shownFuel) !== null)
    .sort((a, b) => priceOf(a, shownFuel)! - priceOf(b, shownFuel)!)
    .slice(0, 5);
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${station.Latitud},${station.Longitud}`;
  const icon = L.divIcon({ html: '<span style="display:block;width:18px;height:18px;border-radius:999px;background:var(--color-primary);border:3px solid #fff"></span>', className: "", iconSize: [18, 18], iconAnchor: [9, 9] });

  const chooseFuel = (next: FuelId) => {
    localStorage.setItem(FUEL_STORAGE_KEY, next);
    setFuel(next);
  };

  const share = async () => {
    const url = `${globalThis.location.origin}/gasolinera/${station.IDEESS}`;
    try {
      if (navigator.share) await navigator.share({ title: name, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareMessage(t("detail.shareCopied"));
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setShareMessage(t("detail.shareError"));
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-10 pt-3 md:pt-6">
      <div className="flex items-center">
        <button type="button" onClick={() => navigate(-1)} aria-label={t("detail.back")} className={`${roundButton} -ml-3`}>
          <LuChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
        <div className="ml-auto flex items-center">
          <button type="button" onClick={share} aria-label={t("detail.share")} className={roundButton}>
            <LuShare2 className="h-5 w-5" aria-hidden="true" />
          </button>
          <FavoritoButton ideess={station.IDEESS} size="lg" />
        </div>
      </div>

      <header className="flex items-center gap-3 pb-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
          {brand ? <img src={brand.logo} alt="" className="h-10 w-10 object-contain" /> : <MdLocalGasStation className="h-7 w-7 text-fg-muted" aria-hidden="true" />}
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-fg">{name}</h1>
          <p className="text-sm text-fg-muted">
            {[station["Dirección"], station.Municipio].filter(Boolean).join(", ")}
            {distance !== null && ` · ${formatDistance(distance)}`}
          </p>
          {brand && esMarcaFavorita(brand.id) && (
            <p className="text-xs font-semibold text-(--color-primary)">{getSocio(brand.id) ? t("table.member") : t("table.yourBrand")}</p>
          )}
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-2 md:items-start">
        <div className="space-y-3">
          <section className={card} aria-label={t("explore.fuelType")}>
            {fuels.length > 1 && (
              <div role="radiogroup" aria-label={t("explore.fuelType")} className="mb-4 flex gap-1 rounded-2xl bg-surface-3 p-1">
                {fuels.map((f) => (
                  <button key={f.id} type="button" role="radio" aria-checked={f.id === shownFuel} onClick={() => chooseFuel(f.id)}
                    className={`tg-press min-h-11 flex-1 rounded-xl text-[13px] font-bold ${f.id === shownFuel ? "bg-surface text-(--color-primary) shadow-sm" : "text-fg-muted"}`}>
                    {f.label}
                  </button>
                ))}
              </div>
            )}
            {price === null ? (
              <p className="text-sm text-fg-muted">{t("detail.noPrices")}</p>
            ) : (
              <p className="text-center text-5xl font-extrabold tracking-tight tabular-nums text-fg">
                {formatPrice(price)}
                <span className="ml-1 text-base font-semibold text-fg-muted">€/L</span>
              </p>
            )}
            <div className="mt-1 flex justify-center text-center">
              <DataFreshness className="!text-xs" />
            </div>
            {dieselB !== null && <p className="mt-2 text-center text-xs text-fg-muted">Gasóleo B · {formatPrice(dieselB)} €/L</p>}
          </section>

          <PriceComparison ideess={station.IDEESS} fuel={shownFuel} liters={liters} />
          {price !== null && <RefuelAdvice ideess={station.IDEESS} fuel={shownFuel} price={price} liters={liters} />}

          <a href={directions} target="_blank" rel="noopener noreferrer" className="tg-press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-(--color-primary) text-[15px] font-bold text-white">
            <LuNavigation className="h-5 w-5" aria-hidden="true" />
            {t("detail.howToGet")}
          </a>
          <CompareButton ideess={station.IDEESS} />
          {isAuthenticated && (
            <Link to={`/profile?${new URLSearchParams({ repostar: station.IDEESS, estacion: station["Rótulo"] ?? "", fuel: shownFuel, precio: price === null ? "" : String(price) })}`}
              className="tg-press flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-(--color-primary) ring-1 ring-line">
              <LuFuel className="h-4 w-4" aria-hidden="true" />
              {t("profile.refuel.logRefuel")}
            </Link>
          )}
          {shareMessage && <p role="status" className="text-center text-xs text-fg-muted">{shareMessage}</p>}

          {(station.Horario || station.horario_parsed) && (
            <section className={card}>
              <h2 className="mb-2 text-sm font-bold text-fg">{t("detail.schedule")}</h2>
              <HorarioDisplay mode="full" horario={station.Horario} horario_parsed={station.horario_parsed} />
            </section>
          )}
        </div>

        <div className="space-y-3">
          {cheaperNearby.length > 0 && (
            <section className="overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
              <h2 className="px-4 pb-1 pt-4 text-sm font-bold text-fg">{t("detail.nearbyByPrice")}</h2>
              <ul className="list-none divide-y divide-line p-0">
                {cheaperNearby.map((g) => (
                  <li key={g.IDEESS}>
                    <Link to={`/gasolinera/${g.IDEESS}`} className="flex min-h-13 items-center gap-3 px-4 py-2 hover:bg-surface-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-fg">{g["Rótulo"]}</span>
                        <span className="block truncate text-xs text-fg-muted">
                          {[g.Municipio, g.distancia_km == null ? "" : formatDistance(g.distancia_km)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="text-base font-extrabold tabular-nums text-fg">{formatPrice(priceOf(g, shownFuel))}</span>
                      <LuChevronRight className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <details onToggle={(e) => setHistoryOpen(e.currentTarget.open)} className="rounded-2xl bg-surface ring-1 ring-line">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between px-4 text-sm font-bold text-fg">
              {t("detail.priceHistory")}
              <LuChevronRight className="h-4 w-4 text-fg-muted" aria-hidden="true" />
            </summary>
            {historyOpen && (
              <ChunkErrorBoundary>
                <Suspense fallback={<div className="min-h-80" aria-busy="true" />}>
                  <HistorialPrecios ideess={station.IDEESS} />
                </Suspense>
              </ChunkErrorBoundary>
            )}
          </details>

          <div className="overflow-hidden rounded-2xl ring-1 ring-line">
            <MapContainer key={station.IDEESS} center={[station.Latitud, station.Longitud]} zoom={15} zoomControl={false} className="z-0 h-48 w-full">
              <TileLayer url={import.meta.env.VITE_MAP_TILE_URL ?? "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"} />
              <Marker position={[station.Latitud, station.Longitud]} icon={icon} />
            </MapContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
