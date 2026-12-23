import { useParams, useNavigate, Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import { Suspense } from "react";
import { lazyWithRetry } from "../lib/lazyWithRetry";
import ChunkErrorBoundary from "./ChunkErrorBoundary";
import FavoritoButton from "./FavoritoButton";
import HorarioDisplay, { type HorarioParsed } from "./HorarioDisplay";
import { getBrandByRotulo } from "../data/brands";
import { useBrandPreferences } from "../hooks/useBrandPreferences";
import PriceComparison from "./PriceComparison";
import { readSavedFuel } from "../lib/filterParams";
import { priceOf } from "../lib/stations";
import { useAuth } from "../contexts/AuthContext";

const HistorialPrecios = lazyWithRetry(() => import("./HistorialPrecios"));

// API URL
const API_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

interface Gasolinera {
  IDEESS: string;
  Rótulo: string;
  Municipio: string;
  Provincia: string;
  Dirección?: string;
  Latitud: number;
  Longitud: number;
  ["Precio Gasolina 95 E5"]: string;
  ["Precio Gasolina 98 E5"]?: string;
  ["Precio Gasoleo A"]: string;
  ["Precio Gasoleo B"]?: string;
  ["Precio Gasoleo Premium"]?: string;
  Horario?: string;
  horario_parsed?: HorarioParsed;
  distancia?: number;
}

const normalizeStation = (g: any): Gasolinera => {
  const rotulo = g?.["Rótulo"] ?? g?.Rotulo ?? "";
  const direccion = g?.["Dirección"] ?? g?.Direccion;
  return {
    ...g,
    "Rótulo": rotulo,
    "Dirección": direccion,
  };
};

// Función para obtener logo
const getBrandLogo = (rotulo?: string): string | null => getBrandByRotulo(rotulo)?.logo ?? null;

// Función para determinar si un precio es bajo
const esPrecioBajo = (precio: string, tipo: "gasolina" | "diesel"): boolean => {
  const precioNum = Number.parseFloat(precio.replace(",", "."));
  if (Number.isNaN(precioNum) || precioNum === 0) return false;
  const umbral = tipo === "gasolina" ? 1.5 : 1.4;
  return precioNum < umbral;
};

export default function GasolineraDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [gasolinera, setGasolinera] = useState<Gasolinera | null>(null);
  const [cercanas, setCercanas] = useState<Gasolinera[]>([]);
  const [ordenCercanas, setOrdenCercanas] = useState<"distancia" | "precio">("distancia");
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [mostrarCombustiblesExtra, setMostrarCombustiblesExtra] = useState(false);
  const { esMarcaFavorita, getSocio } = useBrandPreferences();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    globalThis.scrollTo({ top: 0, behavior: "auto" });

    fetch(`${API_URL}/api/gasolineras/${id}`, { credentials: "include" })
      .then(res => res.json())
      .then(data => setGasolinera(normalizeStation(data)))
      .catch(err => console.error(err));

    fetch(`${API_URL}/api/gasolineras/${id}/cercanas`, { credentials: "include" })
      .then(res => res.json())
      .then(data => setCercanas((data.gasolineras_cercanas ?? []).map((g: any) => normalizeStation(g))))
      .catch(err => console.error(err));
  }, [id]);

  if (!gasolinera) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-(--color-primary) border-t-transparent mb-4"></div>
          <p className="text-fg-muted font-medium">{t('detail.loadingDetails')}</p>
        </div>
      </div>
    );
  }

  const fuelRepostaje = readSavedFuel();
  const precioRepostaje = priceOf(gasolinera as unknown as Record<string, unknown>, fuelRepostaje);
  const logo = getBrandLogo(gasolinera["Rótulo"]);
  const brand = getBrandByRotulo(gasolinera["Rótulo"]);
  const isFavBrand = brand ? esMarcaFavorita(brand.id) : false;
  const isSocioBrand = brand ? getSocio(brand.id) : false;

  // Preparar lista de combustibles
  const combustibles = [
    { nombre: "Gasolina 95 E5", precio: gasolinera["Precio Gasolina 95 E5"], tipo: "gasolina" as const },
    { nombre: "Gasolina 98 E5", precio: gasolinera["Precio Gasolina 98 E5"], tipo: "gasolina" as const },
    { nombre: "Gasóleo A", precio: gasolinera["Precio Gasoleo A"], tipo: "diesel" as const },
    { nombre: "Gasóleo B", precio: gasolinera["Precio Gasoleo B"], tipo: "diesel" as const },
    { nombre: "Gasóleo Premium", precio: gasolinera["Precio Gasoleo Premium"], tipo: "diesel" as const },
  ].filter(c => c.precio && c.precio.trim() !== "" && Number.parseFloat(c.precio.replace(",", ".")) > 0);

  const combustiblesPrioritarios = combustibles.filter(
    (c) => c.nombre === "Gasolina 95 E5" || c.nombre === "Gasóleo A"
  );
  const combustiblesSecundarios = combustibles.filter(
    (c) => c.nombre !== "Gasolina 95 E5" && c.nombre !== "Gasóleo A"
  );

  // Ordenar cercanas
  const cercanasOrdenadas = [...cercanas].sort((a, b) => {
    if (ordenCercanas === "distancia") {
      return (a.distancia ?? 0) - (b.distancia ?? 0);
    }
    const precioA = Number.parseFloat(a["Precio Gasolina 95 E5"].replace(",", "."));
    const precioB = Number.parseFloat(b["Precio Gasolina 95 E5"].replace(",", "."));
    return precioA - precioB;
  });

  const handleShare = async () => {
    const shareUrl = `${globalThis.location.origin}/gasolinera/${gasolinera.IDEESS}`;
    const shareTitle = gasolinera["Rótulo"];
    const shareText = `${shareTitle} · ${gasolinera.Municipio}, ${gasolinera.Provincia}`;

    try {
      if (globalThis.navigator.share) {
        await globalThis.navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
      } else if (globalThis.navigator.clipboard?.writeText) {
        await globalThis.navigator.clipboard.writeText(shareUrl);
      } else {
        throw new Error('Share unavailable');
      }

      setShareFeedback(t('detail.shareCopied', { defaultValue: 'Enlace copiado' }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setShareFeedback(t('detail.shareError', { defaultValue: 'No se pudo compartir' }));
    }

    globalThis.setTimeout(() => setShareFeedback(null), 2200);
  };

  const iconUrl = logo || "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png";
  const icon = L.divIcon({
    html: `<div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center"><img src="${iconUrl}" style="width:40px;height:40px;object-fit:contain;filter:drop-shadow(0 2px 6px rgba(0,0,0,0.45));" /></div>`,
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 44],
    popupAnchor: [0, -44],
  });

  return (
    <div className="min-h-screen bg-surface pb-16 sm:pb-12">
      <div className="max-w-4xl mx-auto px-4 py-5 sm:py-8 space-y-4 sm:space-y-6">

        {/* HEADER CON BOTÓN VOLVER */}
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-(--color-primary) transition-colors font-medium"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          {t('detail.back')}
        </button>

        {/* CARD PRINCIPAL CON LOGO */}
        <div className="bg-surface rounded-2xl border border-line shadow-sm p-4 sm:p-6">
          {/* Logo + Nombre + Acciones */}
          <div className="flex items-start gap-3 sm:gap-4">
            {logo ? (
              <img
                src={logo}
                alt={gasolinera["Rótulo"]}
                width={64}
                height={64}
                decoding="async"
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain shrink-0 rounded-xl bg-surface border border-line p-1.5 shadow-sm"
              />
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-(--color-primary) flex items-center justify-center text-white font-bold text-xl shrink-0">
                {(gasolinera["Rótulo"] ?? "").substring(0, 2).toUpperCase()}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-fg leading-tight flex items-center flex-wrap gap-2">
                {gasolinera["Rótulo"]}
                {isFavBrand && (
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${isSocioBrand ? 'bg-amber-100 text-amber-700' : 'bg-tg-b-eef0ff text-(--color-primary)'}`}>
                    {isSocioBrand ? t('table.member', { defaultValue: 'Socio' }) : t('table.yourBrand', { defaultValue: 'Tu marca' })}
                  </span>
                )}
              </h1>
              <p className="text-sm text-fg-muted mt-0.5">
                {gasolinera.Municipio}, {gasolinera.Provincia}
              </p>
              {gasolinera.Dirección && (
                <p className="text-xs text-fg-muted mt-0.5 truncate">{gasolinera.Dirección}</p>
              )}
            </div>

            <div className="shrink-0">
              <FavoritoButton ideess={gasolinera.IDEESS} size="lg" showLabel />
            </div>
          </div>

          {isAuthenticated && (
            <Link
              to={`/profile?${new URLSearchParams({
                repostar: gasolinera.IDEESS,
                estacion: gasolinera["Rótulo"] ?? "",
                fuel: fuelRepostaje,
                precio: precioRepostaje === null ? "" : String(precioRepostaje),
              })}`}
              className="mt-3 flex min-h-11 items-center justify-center rounded-xl border border-(--color-primary) px-4 text-sm font-semibold text-(--color-primary)"
            >
              {t("profile.refuel.logRefuel")}
            </Link>
          )}

          {/* RESUMEN RÁPIDO (primer fold) */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {combustiblesPrioritarios.map((combustible) => (
              <div
                key={combustible.nombre}
                className="relative rounded-xl border border-blue-100 bg-linear-to-br from-blue-50 to-surface p-3"
              >
                <span className="text-[11px] text-blue-700 font-semibold uppercase tracking-wide block">{combustible.nombre}</span>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-fg">{combustible.precio}</span>
                  <span className="text-xs text-fg-muted">€/L</span>
                </div>
                {combustible.precio && esPrecioBajo(combustible.precio, combustible.tipo) && (
                  <span className="absolute top-2 right-2 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Bajo
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* BOTONES DE ACCIÓN */}
          <div className="flex flex-wrap gap-2 mt-4">
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${gasolinera.Latitud},${gasolinera.Longitud}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-none inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 bg-(--color-primary) text-white rounded-xl hover:bg-[#0A128C] transition text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-primary) focus-visible:ring-offset-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
              </svg>
              {t('detail.howToGet')}
            </a>

            <button
              type="button"
              onClick={handleShare}
              className="flex-1 sm:flex-none inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 border border-line rounded-xl hover:bg-surface-2 transition text-sm font-medium text-fg-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-primary) focus-visible:ring-offset-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
              </svg>
              {t('detail.share')}
            </button>
          </div>

          {shareFeedback && (
            <p className="mt-2 text-xs font-medium text-fg-muted">{shareFeedback}</p>
          )}

          {/* Combustibles secundarios en bloque compacto */}
          {combustiblesSecundarios.length > 0 && (
            <div className="mt-4 rounded-xl border border-line bg-surface-2/50 overflow-hidden">
              <button
                type="button"
                onClick={() => setMostrarCombustiblesExtra(prev => !prev)}
                className="w-full flex items-center justify-between px-3 py-3 text-left"
                aria-expanded={mostrarCombustiblesExtra}
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-(--color-primary)">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                  </svg>
                  {t('detail.moreFuels', { defaultValue: `Ver más combustibles (${combustiblesSecundarios.length})` })}
                </span>
                <svg
                  className={`w-4 h-4 text-fg-muted transition-transform duration-200 ${mostrarCombustiblesExtra ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {mostrarCombustiblesExtra && (
                <div className="px-3 pb-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {combustiblesSecundarios.map((combustible) => (
                    <div key={combustible.nombre} className="rounded-lg border border-line bg-surface p-2.5">
                      <p className="text-xs text-fg-muted">{combustible.nombre}</p>
                      <p className="text-base font-bold text-fg">
                        {combustible.precio}
                        <span className="ml-1 text-xs font-normal text-fg-muted">€/L</span>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <PriceComparison ideess={id ?? ""} fuel={readSavedFuel()} />

        {/* HORARIO */}
        {(gasolinera.Horario || gasolinera.horario_parsed) && (
          <div className="bg-surface rounded-2xl border border-line shadow-sm p-4 sm:p-6">
            <h2 className="text-xs font-semibold text-fg-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {t('detail.schedule')}
            </h2>
            <HorarioDisplay
              mode="full"
              horario={gasolinera.Horario}
              horario_parsed={gasolinera.horario_parsed}
            />
          </div>
        )}

        {/* MAPA */}
        <div className="bg-surface rounded-2xl border border-line shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between">
            <h2 className="text-xs font-semibold text-fg-muted uppercase tracking-wider flex items-center gap-1.5">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
              </svg>
              {t('detail.location')}
            </h2>
            <span className="text-xs text-fg-muted font-mono">
              {gasolinera.Latitud.toFixed(5)}, {gasolinera.Longitud.toFixed(5)}
            </span>
          </div>

          <MapContainer
            center={[gasolinera.Latitud, gasolinera.Longitud]}
            zoom={16}
            zoomControl={false}
            className="h-56 sm:h-80 w-full z-0"
            style={{ zIndex: 0 }}
          >
            <TileLayer url={import.meta.env.VITE_MAP_TILE_URL ?? "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"} />
            <Marker position={[gasolinera.Latitud, gasolinera.Longitud]} icon={icon}>
              <Popup>
                <div className="p-2">
                  <p className="font-semibold">{gasolinera["Rótulo"]}</p>
                  <p className="text-sm text-fg-muted">{gasolinera.Municipio}</p>
                </div>
              </Popup>
            </Marker>
          </MapContainer>
        </div>

        {/* HISTORIAL DE PRECIOS */}
        <ChunkErrorBoundary>
          <Suspense fallback={<div className="bg-surface rounded-xl shadow-lg p-6 min-h-80" aria-busy="true" />}>
            <HistorialPrecios ideess={gasolinera.IDEESS} />
          </Suspense>
        </ChunkErrorBoundary>

        {/* GASOLINERAS CERCANAS */}
        {cercanas.length > 0 && (
          <div className="bg-surface rounded-2xl border border-line shadow-sm p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-semibold text-fg-muted uppercase tracking-wider">
                {t('detail.nearbyStations', { count: cercanas.length })}
              </h2>

              {/* SELECTOR DE ORDEN */}
              <div className="flex gap-1 bg-surface-3 rounded-lg p-0.5">
                <button
                  onClick={() => setOrdenCercanas("distancia")}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                    ordenCercanas === "distancia"
                      ? "bg-surface text-(--color-primary) shadow-sm"
                      : "text-fg-muted hover:text-fg-2"
                  }`}
                >
                  {t('detail.sortByDistance')}
                </button>
                <button
                  onClick={() => setOrdenCercanas("precio")}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                    ordenCercanas === "precio"
                      ? "bg-surface text-(--color-primary) shadow-sm"
                      : "text-fg-muted hover:text-fg-2"
                  }`}
                >
                  {t('detail.sortByPrice')}
                </button>
              </div>
            </div>

            <div className="divide-y divide-surface-2">
              {cercanasOrdenadas.slice(0, 5).map((g, index) => {
                const logoC = getBrandLogo(g["Rótulo"]);
                const distanciaKm = g.distancia ? (g.distancia / 1000).toFixed(1) : null;

                return (
                  <button
                    key={g.IDEESS}
                    onClick={() => navigate(`/gasolinera/${g.IDEESS}`)}
                    className="w-full flex items-center gap-3 py-3 hover:bg-surface-2/70 transition-colors text-left rounded-xl px-2 -mx-2"
                  >
                    <span className="w-5 h-5 rounded-full bg-(--color-primary)/10 text-(--color-primary) flex items-center justify-center text-[10px] font-bold shrink-0">
                      {index + 1}
                    </span>
                    {logoC ? (
                      <img src={logoC} alt="" className="w-9 h-9 object-contain shrink-0 rounded-lg bg-surface border border-line p-1 shadow-sm" />
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-(--color-primary) flex items-center justify-center text-white font-bold text-xs shrink-0">
                        {g["Rótulo"].substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-fg text-sm truncate">{g["Rótulo"]}</p>
                      <p className="text-xs text-fg-muted">
                        {g.Municipio}{distanciaKm ? ` · ${distanciaKm} km` : ""}
                      </p>
                    </div>
                    <div className="flex gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-[10px] text-fg-muted">G95</p>
                        <p className="text-sm font-bold text-fg">{g["Precio Gasolina 95 E5"]}€</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-fg-muted">GOA</p>
                        <p className="text-sm font-bold text-fg">{g["Precio Gasoleo A"]}€</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
