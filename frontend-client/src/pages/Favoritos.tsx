import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuChevronDown, LuHeart } from "react-icons/lu";
import { useFavorites } from "../hooks/useFavorites";
import { useAuth } from "../contexts/AuthContext";
import { useLocationContext } from "../contexts/LocationContext";
import { useBrandPreferences } from "../hooks/useBrandPreferences";
import StationListCard, { type StationListItem } from "../components/StationListCard";
import ChunkErrorBoundary from "../components/ChunkErrorBoundary";
import { getBrandByRotulo } from "../data/brands";
import { FUELS, computeTiers, distanceKm, getFuel, parsePrice, tierOf, type FuelId } from "../lib/stations";
import { fuelIdOfProfile } from "../components/profile/fuelOptions";
import { lazyWithRetry } from "../lib/lazyWithRetry";
import { fetchGasolinerasLote, type GasolineraLote } from "../api/favorites";

const PrediccionRepostaje = lazyWithRetry(() => import("../components/PrediccionRepostaje"));

export default function Favoritos() {
  const { t, i18n } = useTranslation();
  const { isAuthenticated, user } = useAuth();
  const { favoritos, loading: favLoading } = useFavorites();
  const { location } = useLocationContext();
  const { esMarcaFavorita, getSocio } = useBrandPreferences();
  const [gasolineras, setGasolineras] = useState<GasolineraLote[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [chosenFuel, setChosenFuel] = useState<FuelId | null>(null);
  const [showPrediction, setShowPrediction] = useState(false);
  const fuel = chosenFuel ?? fuelIdOfProfile(user?.combustible_favorito);

  // Sin sesión también: las favoritas viven en este dispositivo.
  const key = [...new Set(favoritos)].sort((a, b) => a.localeCompare(b)).join(",");
  const load = useCallback(async (ids: string) => {
    try {
      setGasolineras(ids ? await fetchGasolinerasLote(ids.split(",")) : []);
      setStatus("ready");
    } catch (error) {
      console.error("No se pudieron cargar las favoritas", error);
      setStatus("error");
    }
  }, []);
  useEffect(() => {
    if (!favLoading) void load(key);
  }, [key, favLoading, load]);

  // Ordenadas por precio; las que no venden el combustible elegido, al final.
  const cards = useMemo<StationListItem[]>(() => {
    const field = getFuel(fuel).field;
    const tiers = computeTiers(gasolineras.map((g) => parsePrice(g[field])).filter((p): p is number => p !== null));
    const list = gasolineras
      .filter((g) => favoritos.includes(String(g.IDEESS)))
      .map((g): StationListItem => {
        const name = g["Rótulo"] ?? "";
        const price = parsePrice(g[field]);
        const brandId = getBrandByRotulo(name)?.id;
        const lat = Number(g.Latitud);
        const lon = Number(g.Longitud);
        return {
          id: String(g.IDEESS),
          name,
          place: g.Municipio ?? "",
          price,
          tier: tierOf(price, tiers),
          distanceKm: location && Number.isFinite(lat) && Number.isFinite(lon) ? distanceKm(location.lat, location.lon, lat, lon) : null,
          cheapest: false,
          member: brandId && getSocio(brandId) ? "partner" : brandId && esMarcaFavorita(brandId) ? "favorite" : "none",
          cambioAyer: g.cambio_ayer?.[fuel] ?? null,
        };
      })
      .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    if (list.length > 1 && list[0].price !== null) list[0].cheapest = true;
    return list;
  }, [gasolineras, favoritos, fuel, location, esMarcaFavorita, getSocio]);

  const priced = cards.map((c) => c.price).filter((p): p is number => p !== null);
  const spread = priced.length > 1 ? Math.round((priced[priced.length - 1] - priced[0]) * 1000) / 10 : 0;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5 md:max-w-4xl md:py-8">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-fg">{t("favorites.title")}</h1>
        {cards.length > 0 && (
          <p className="text-sm text-fg-muted">
            {t("favorites.stationSaved", { count: cards.length })}
            {spread > 0 && ` · ${t("favorites.spread", { cents: spread.toLocaleString(i18n.language) })}`}
          </p>
        )}
      </header>

      {status === "loading" || favLoading ? (
        <div className="space-y-2.5" aria-busy="true" aria-label={t("favorites.loadingFavorites")}>
          {[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface-3" />)}
        </div>
      ) : status === "error" ? (
        <div role="alert" className="rounded-2xl bg-surface p-5 text-center ring-1 ring-line">
          <p className="text-sm text-fg-2">{t("favorites.loadError")}</p>
          <button type="button" onClick={() => { setStatus("loading"); void load(key); }} className="tg-press mt-3 min-h-11 rounded-xl bg-(--color-primary) px-5 text-sm font-semibold text-white">
            {t("favorites.retry")}
          </button>
        </div>
      ) : cards.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <LuHeart className="mx-auto h-10 w-10 text-fg-muted" aria-hidden="true" />
          <p className="mx-auto mt-3 max-w-xs text-fg-2">{t("favorites.noFavoritesDescription")}</p>
          <Link to="/gasolineras" className="tg-press mt-5 inline-flex min-h-11 items-center rounded-xl bg-(--color-primary) px-6 text-sm font-semibold text-white">
            {t("favorites.searchStations")}
          </Link>
        </div>
      ) : (
        <>
          <div role="radiogroup" aria-label={t("explore.fuelType")} className="grid grid-cols-4 gap-1 rounded-2xl bg-surface-3 p-1 md:max-w-sm">
            {FUELS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={f.id === fuel}
                onClick={() => setChosenFuel(f.id)}
                className={`tg-press min-h-11 rounded-xl text-[13px] font-bold ${f.id === fuel ? "bg-surface text-(--color-primary) shadow-sm" : "text-fg-muted"}`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {cards.length > 1 && (
            <Link to={`/comparar?ids=${cards.slice(0, 3).map((c) => c.id).join(",")}`} className="tg-press flex min-h-11 items-center justify-center rounded-xl text-sm font-semibold text-(--color-primary) ring-1 ring-line">
              {t("compare.favorites")}
            </Link>
          )}

          <ul className="grid list-none grid-cols-1 gap-2.5 p-0 md:grid-cols-2">
            {cards.map((card) => <li key={card.id}><StationListCard data={card} /></li>)}
          </ul>

          {/* La predicción es secundaria y pesada: se carga al abrirla. */}
          <details className="group rounded-2xl bg-surface ring-1 ring-line" onToggle={(e) => setShowPrediction(e.currentTarget.open)}>
            <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between px-4 text-[15px] font-semibold text-fg">
              {t("favorites.prediction")}
              <LuChevronDown className="h-4 w-4 text-fg-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            {showPrediction && (
              <div className="p-2">
                <ChunkErrorBoundary>
                  <Suspense fallback={<div className="min-h-60" aria-busy="true" />}>
                    <PrediccionRepostaje gasolineras={gasolineras} />
                  </Suspense>
                </ChunkErrorBoundary>
              </div>
            )}
          </details>
        </>
      )}

      {!isAuthenticated && (
        <p className="px-1 text-xs text-fg-muted">
          {t("favorites.guestNotice")}{" "}
          <Link to="/login" className="font-semibold text-(--color-primary) underline">{t("favorites.guestLogin")}</Link>
        </p>
      )}
    </div>
  );
}
