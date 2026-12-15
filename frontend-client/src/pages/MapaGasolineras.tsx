import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useNavigate } from "react-router-dom";
import { LuX, LuMapPin, LuNavigation, LuExternalLink, LuClock, LuLocateFixed } from "react-icons/lu";
import { MdLocalGasStation } from "react-icons/md";
import { fetchGasMarkers, type GasMarker } from "../api/gasolineras";
import type { GeocodingLocation } from "../api/geocoding";
import HorarioDisplay, { type HorarioParsed } from "../components/HorarioDisplay";
import MapSearchBox from "../components/MapSearchBox";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";
import { useIsCoarsePointer } from "../hooks/useIsCoarsePointer";
import { getBrandByRotulo } from "../data/brands";
import { useBrandPreferences } from "../hooks/useBrandPreferences";
import DataFreshness from '../components/DataFreshness';

const API_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL
  ?? "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION
  ?? "&copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors";

interface Gasolinera {
  IDEESS: string;
  Rótulo: string;
  Municipio: string;
  Provincia: string;
  Latitud: number;
  Longitud: number;
  ["Precio Gasolina 95 E5"]: string;
  ["Precio Gasoleo A"]: string;
}

function normalizeStation<T extends Record<string, unknown>>(station: T): T & {
  [key: string]: unknown;
} {
  const rotulo = (station["Rótulo"] as string | undefined) ?? (station.Rotulo as string | undefined) ?? "";
  const direccion = (station["Dirección"] as string | undefined) ?? (station.Direccion as string | undefined);
  const direccionFields = direccion === undefined
    ? {}
    : { "Dirección": direccion, Direccion: direccion };
  return {
    ...station,
    "Rótulo": rotulo,
    Rotulo: rotulo,
    ...direccionFields,
  };
}

interface GasClusterMarker {
  type: "cluster";
  latitude: number;
  longitude: number;
  count: number;
  min_precio_95_e5?: string;
}

interface GasolineraDetail extends Gasolinera {
  Dirección?: string;
  ["Precio Gasolina 98 E5"]?: string;
  ["Precio Gasoleo B"]?: string;
  ["Precio Gasoleo Premium"]?: string;
  Horario?: string;
  horario_parsed?: HorarioParsed;
}

// Crear icono de estacion. En zoom detalle prioriza logo de marca.
function createIcon(imageUrl?: string | null, stationName?: string) {
  if (!imageUrl) {
    const initials = (stationName || "GS").split(/\s+/).join(" ").trim().slice(0, 2).toUpperCase();
    return L.divIcon({
      html: `<div style="width:24px;height:24px;display:flex;align-items:center;justify-content:center;background:#111827;color:white;border-radius:50%;border:2px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.35);font-size:9px;font-weight:700;letter-spacing:0.02em">${initials}</div>`,
      className: "",
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      popupAnchor: [0, -12],
    });
  }

  return L.divIcon({
    html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center"><img src="${imageUrl}" style="width:28px;height:28px;object-fit:contain;filter:drop-shadow(0 1px 4px rgba(0,0,0,0.45));" /></div>`,
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  });
}

// Icono circular para la ubicaciÃ³n del usuario (estilo Google Maps)
const userLocationIcon = L.divIcon({
  html: `
    <div class="user-location-dot">
      <div class="user-location-pulse"></div>
      <div class="user-location-center"></div>
    </div>
  `,
  className: 'user-location-marker',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20]
});

function getBrandIcon(rotulo?: string): string | null {
  return getBrandByRotulo(rotulo)?.logo ?? null;
}

function getBrandLogo(rotulo?: string): string | null {
  return getBrandIcon(rotulo);
}

const GEO_STORAGE_KEY = "gas_last_location";

function readSavedLocation(): [number, number] | null {
  try {
    const raw = localStorage.getItem(GEO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length === 2 &&
        typeof parsed[0] === "number" && typeof parsed[1] === "number") {
      return [parsed[0], parsed[1]];
    }
    return null;
  } catch { return null; }
}

// Solo posiciona el mapa una vez cuando la ubicación es concedida.
// Usa setTimeout(0) para diferir el setView hasta DESPUÉS de que todos
// los efectos de React hayan corrido (especialmente el registro del
// listener moveend en GasMapController) — sin esto el evento se pierde.
function MapUpdater({ center, enabled }: { center: [number, number]; enabled: boolean }) {
  const map = useMap();
  const hasSetRef = useRef(false);
  const userInteractedRef = useRef(false);

  useMapEvents({
    dragstart: () => { userInteractedRef.current = true; },
    click: () => { userInteractedRef.current = true; },
  });

  useEffect(() => {
    if (!enabled || hasSetRef.current || userInteractedRef.current) return;
    hasSetRef.current = true;
    const id = setTimeout(() => {
      map.setView(center, 13, { animate: true });
    }, 0);
    return () => clearTimeout(id);
  }, [center, enabled, map]);
  return null;
}

interface GasMapControllerProps {
  onMarkersUpdate: (markers: GasMarker[]) => void;
  onLoading: (loading: boolean) => void;
  onZoomChange: (zoom: number) => void;
}

function GasMapController({ onMarkersUpdate, onLoading, onZoomChange }: Readonly<GasMapControllerProps>) {
  const map = useMap();
  const fetchSeqRef = useRef(0);

  const fetchMarkers = useCallback(async () => {
    const currentSeq = ++fetchSeqRef.current;

    const bounds = map.getBounds();
    const ne = bounds.getNorthEast();
    const sw = bounds.getSouthWest();
    const zoom = map.getZoom();
    const latPad = Math.max(0.01, (ne.lat - sw.lat) * 0.15);
    const lonPad = Math.max(0.01, (ne.lng - sw.lng) * 0.15);

    onZoomChange(zoom);

    onLoading(true);
    try {
      const markers = await fetchGasMarkers({
        lat_ne: Math.min(90, ne.lat + latPad),
        lon_ne: Math.min(180, ne.lng + lonPad),
        lat_sw: Math.max(-90, sw.lat - latPad),
        lon_sw: Math.max(-180, sw.lng - lonPad),
        zoom,
      });
      if (currentSeq === fetchSeqRef.current) {
        onMarkersUpdate(markers);
      }
    } catch (err) {
      console.error("Gas markers fetch error:", err);
      if (currentSeq === fetchSeqRef.current) {
        onMarkersUpdate([]);
      }
    } finally {
      if (currentSeq === fetchSeqRef.current) {
        onLoading(false);
      }
    }
  }, [map, onMarkersUpdate, onLoading, onZoomChange]);

  const runFetchForCurrentViewport = useCallback(() => {
    map.invalidateSize();
    globalThis.requestAnimationFrame(() => {
      void fetchMarkers();
    });
  }, [fetchMarkers, map]);

  useEffect(() => {
    map.whenReady(runFetchForCurrentViewport);
  }, [map, runFetchForCurrentViewport]);

  useEffect(() => {
    const onResize = () => {
      map.invalidateSize();
    };

    globalThis.addEventListener("resize", onResize);
    return () => {
      globalThis.removeEventListener("resize", onResize);
    };
  }, [map]);

  useMapEvents({
    moveend: () => {
      void fetchMarkers();
    },
  });

  return null;
}

function createClusterDivIcon(count: number): L.DivIcon {
  const size = Math.min(28 + Math.log2(count + 1) * 4, 46);
  const label = count > 999 ? "999+" : String(count);
  return L.divIcon({
    html: `<div style="width:${size}px;height:${size}px;background:#0F766E;border-radius:50%;display:flex;align-items:center;justify-content:center;color:white;font-size:11px;font-weight:700;border:2px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.35);cursor:pointer">${label}</div>`,
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

const SPAIN_BOUNDS: [[number, number], [number, number]] = [[35.7, -9.7], [43.9, 3.4]];
const DEFAULT_CENTER: [number, number] = [40.2, -3.5];

function DefaultSpainViewController({ enabled }: Readonly<{ enabled: boolean }>) {
  const map = useMap();

  useEffect(() => {
    if (!enabled) {
      return;
    }
    map.fitBounds(SPAIN_BOUNDS, { padding: [24, 24] });
  }, [enabled, map]);

  return null;
}

function LocateMeController({ target }: { target: [number, number] | null }) {
  const map = useMap();
  const prevRef = useRef<[number, number] | null>(null);
  useEffect(() => {
    if (!target) return;
    if (prevRef.current && prevRef.current[0] === target[0] && prevRef.current[1] === target[1]) return;
    prevRef.current = target;
    map.setView(target, 14, { animate: true });
  }, [target, map]);
  return null;
}

interface SearchTarget {
  coords: [number, number];
  seq: number;
}

// Vuela a la ubicación buscada. Usa un contador `seq` (no solo coords) para
// poder repetir el vuelo aunque el usuario busque el mismo sitio dos veces.
function SearchFlyToController({ target }: Readonly<{ target: SearchTarget | null }>) {
  const map = useMap();
  const prevSeqRef = useRef<number | null>(null);
  useEffect(() => {
    if (!target || target.seq === prevSeqRef.current) return;
    prevSeqRef.current = target.seq;
    map.flyTo(target.coords, Math.max(map.getZoom(), 14), { animate: true, duration: 1 });
  }, [target, map]);
  return null;
}

const searchLocationIcon = L.divIcon({
  html: `<div style="width:30px;height:30px;display:flex;align-items:center;justify-content:center;background:#DC2626;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 8px rgba(0,0,0,0.4);border:2px solid white"></div>`,
  className: "",
  iconSize: [30, 30],
  iconAnchor: [15, 28],
  popupAnchor: [0, -26],
});

interface ClusterCircleProps {
  marker: GasClusterMarker;
}

function ClusterCircle({ marker }: Readonly<ClusterCircleProps>) {
  const map = useMap();
  const icon = useMemo(() => createClusterDivIcon(marker.count), [marker.count]);

  return (
    <Marker
      position={[marker.latitude, marker.longitude]}
      icon={icon}
      eventHandlers={{
        click: () => map.flyTo([marker.latitude, marker.longitude], Math.min(map.getZoom() + 2, 17)),
      }}
    />
  );
}

interface GasolineraDrawerProps {
  ideess: string | null;
  onClose: () => void;
}

function GasolineraDrawer({ ideess, onClose }: Readonly<GasolineraDrawerProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<GasolineraDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ideess) { setDetail(null); return; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDetail(null);
    fetch(`${API_URL}/api/gasolineras/${ideess}`, { credentials: "include" })
      .then(r => r.json())
      .then(d => { if (!cancelled) setDetail(normalizeStation(d) as GasolineraDetail); })
      .catch(() => { if (!cancelled) setError(t("detail.loadingDetails")); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [ideess, t]);

  useEffect(() => {
    if (!ideess) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    globalThis.addEventListener("keydown", onKeyDown);
    return () => globalThis.removeEventListener("keydown", onKeyDown);
  }, [ideess, onClose]);

  const isOpen = !!ideess;
  useBodyScrollLock(isOpen);
  const logo = detail ? getBrandLogo(detail["Rótulo"]) : null;
  const { esMarcaFavorita, getSocio } = useBrandPreferences();
  const brand = detail ? getBrandByRotulo(detail["Rótulo"]) : null;
  const isFavBrand = brand ? esMarcaFavorita(brand.id) : false;
  const isSocioBrand = brand ? getSocio(brand.id) : false;

  const combustibles = detail ? [
    { label: "G95", nombre: "Gasolina 95 E5", precio: detail["Precio Gasolina 95 E5"] },
    { label: "G98", nombre: "Gasolina 98 E5", precio: detail["Precio Gasolina 98 E5"] },
    { label: "GOA", nombre: "Gasóleo A", precio: detail["Precio Gasoleo A"] },
    { label: "GOP", nombre: "Gasóleo Premium", precio: detail["Precio Gasoleo Premium"] },
  ].filter(c => c.precio && c.precio.trim() !== "" && Number.parseFloat(c.precio.replace(",", ".")) > 0) : [];

  return (
    <>
      {/* Backdrop móvil */}
      {isOpen && (
        <button
          type="button"
          className="fixed inset-0 bg-black/30 z-900 md:hidden w-full cursor-default"
          aria-label="Cerrar"
          onClick={onClose}
        />
      )}

      {/* Panel drawer */}
      <div
        className={`
          fixed bottom-0 left-0 right-0
          md:bottom-auto md:top-0 md:right-0 md:left-auto
          h-[44dvh] md:h-full md:w-90
          bg-white shadow-2xl z-1000
          transition-all duration-300 ease-in-out
          rounded-t-2xl md:rounded-none
          ${isOpen ? "translate-y-0 md:translate-x-0" : "translate-y-full md:translate-x-full"}
          flex flex-col overflow-hidden
        `}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {logo ? (
              <img src={logo} alt="" className="w-10 h-10 object-contain shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-[#000C74] flex items-center justify-center text-white font-bold text-sm shrink-0">
                <MdLocalGasStation size={20} />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-semibold text-[#000C74] text-base leading-tight truncate flex items-center gap-1.5">
                {detail?.["Rótulo"] ?? t("map.title")}
                {isFavBrand && (
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${isSocioBrand ? 'bg-amber-100 text-amber-700' : 'bg-[#EEF0FF] text-[#000C74]'}`}>
                    {isSocioBrand ? t('table.member', { defaultValue: 'Socio' }) : t('table.yourBrand', { defaultValue: 'Tu marca' })}
                  </span>
                )}
              </h2>
              {detail && (
                <p className="text-xs text-gray-500 truncate">{detail.Municipio}, {detail.Provincia}</p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-100 transition shrink-0 ml-2"
            aria-label={t("common.close")}
          >
            <LuX className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {loading && (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-4 border-[#000C74] border-t-transparent" />
            </div>
          )}

          {error && (
            <div className="text-center text-red-500 text-sm py-8">{error}</div>
          )}

          {detail && !loading && (
            <>
              {/* Horario destacado */}
              {(detail.Horario || detail.horario_parsed) && (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-3">
                  <h3 className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <LuClock size={13} />
                    {t("detail.schedule")}
                  </h3>
                  <HorarioDisplay
                    mode="compact"
                    horario={detail.Horario}
                    horario_parsed={detail.horario_parsed}
                  />
                </div>
              )}

              {/* Dirección */}
              {detail.Dirección && (
                <div className="flex items-start gap-2 text-sm text-gray-600">
                  <LuMapPin className="text-gray-400 mt-0.5 shrink-0" size={15} />
                  <span>{detail.Dirección}</span>
                </div>
              )}

              {/* Precios */}
              {combustibles.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                    {t("detail.fuelPrices")}
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {combustibles.map(c => (
                      <div key={c.label} className="bg-gray-50 rounded-xl px-3 py-3 border border-gray-100">
                        <p className="text-xs text-gray-500 mb-0.5">{c.nombre}</p>
                        <p className="text-xl font-bold text-gray-900 leading-tight">
                          {c.precio}
                          <span className="text-xs font-normal text-gray-500 ml-1">€/L</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer con acciones */}
        {detail && !loading && (
          <div className="px-4 py-3 border-t border-gray-100 shrink-0 flex gap-2">
            <button
              onClick={() => navigate(`/gasolinera/${detail.IDEESS}`)}
              className="flex-1 min-h-11 flex items-center justify-center gap-2 py-2.5 bg-[#000C74] text-white rounded-xl hover:bg-[#001A8A] transition text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#000C74] focus-visible:ring-offset-2"
            >
              <LuExternalLink size={15} />
              {t("common.viewDetails")}
            </button>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${detail.Latitud},${detail.Longitud}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 flex items-center justify-center gap-2 px-4 py-2.5 border-2 border-[#000C74] text-[#000C74] rounded-xl hover:bg-[#F0F2FF] transition text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#000C74] focus-visible:ring-offset-2"
            >
              <LuNavigation size={15} />
              {t("detail.howToGet")}
            </a>
          </div>
        )}
      </div>
    </>
  );
}

export default function MapaGasolineras() {
  const { t } = useTranslation();
  const isTouchDevice = useIsCoarsePointer();
  const [markers, setMarkers] = useState<GasMarker[]>([]);

  // Inicializa con la última ubicación guardada para evitar el flash de España
  const savedLoc = useMemo(() => readSavedLocation(), []);
  const [userLocation, setUserLocation] = useState<[number, number]>(savedLoc ?? DEFAULT_CENTER);
  const [loading, setLoading] = useState(false);
  const [locationGranted, setLocationGranted] = useState(savedLoc !== null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapZoom, setMapZoom] = useState(savedLoc ? 13 : 6);

  const [locateMeTarget, setLocateMeTarget] = useState<[number, number] | null>(null);
  const [locatingMe, setLocatingMe] = useState(false);

  const [searchTarget, setSearchTarget] = useState<SearchTarget | null>(null);
  const [searchMarker, setSearchMarker] = useState<GeocodingLocation | null>(null);
  const searchSeqRef = useRef(0);

  const handleSearchSelect = useCallback((location: GeocodingLocation) => {
    setSearchMarker(location);
    setSearchTarget({ coords: [location.lat, location.lng], seq: ++searchSeqRef.current });
  }, []);

  const prevLocationRef = useRef<[number, number] | null>(savedLoc);

  useEffect(() => {
    let watchId: number | null = null;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        prevLocationRef.current = [lat, lon];
        localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify([lat, lon]));
        setUserLocation([lat, lon]);
        setLocationGranted(true);
      },
      (error) => {
        console.warn("No se pudo obtener ubicacion inicial:", error.message);
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );

    // Solo actualiza el marcador si el usuario se movió >100m — evita re-renders innecesarios
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const prev = prevLocationRef.current;
        if (prev) {
          const dLat = lat - prev[0];
          const dLon = lon - prev[1];
          if (Math.hypot(dLat, dLon) < 0.001) return;
        }
        prevLocationRef.current = [lat, lon];
        localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify([lat, lon]));
        setUserLocation([lat, lon]);
        setLocationGranted(true);
      },
      (error) => {
        console.warn("No se pudo refinar ubicacion:", error.message);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 }
    );

    return () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, []);

  const stationMarkers = markers.filter((m): m is { type: "station"; station: Gasolinera } => m.type === "station");
  const clusterMarkers = markers.filter((m): m is GasClusterMarker => m.type === "cluster");
  const showBrandLogos = mapZoom >= 14;

  const handleLocateMe = () => {
    if (!navigator.geolocation || locatingMe) return;
    setLocatingMe(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coord: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify(coord));
        setUserLocation(coord);
        setLocationGranted(true);
        setLocateMeTarget(coord);
        setLocatingMe(false);
      },
      () => setLocatingMe(false),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  };

  const getStatusMessage = () => {
    if (loading) return t("map.loadingLocation");
    if (clusterMarkers.length > 0) return `Mostrando ${clusterMarkers.length} clusters`;
    if (locationGranted) return t("map.nearbyStations", { count: stationMarkers.length });
    return t("map.showingStations", { count: stationMarkers.length });
  };

  return (
    <div className="w-full h-[calc(100dvh-60px)] md:h-[calc(100dvh-64px)] flex flex-col relative overflow-hidden">

      {/* ENCABEZADO MAPA */}
      <div className="bg-[#000C74] text-white shadow z-10 shrink-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <MdLocalGasStation size={20} /> {t("map.title")}
              </h2>
              <p className="text-white/70 text-xs mt-0.5">{getStatusMessage()}</p>
            </div>
            {locationGranted && (
              <div className="hidden sm:flex items-center gap-2 bg-green-500/20 px-3 py-1.5 rounded-lg border border-green-400/50 shrink-0">
                <svg className="w-4 h-4 text-green-300" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                </svg>
                <span className="text-xs font-medium text-green-300">{t("map.locationDetected")}</span>
              </div>
            )}
          </div>
          <div className="mt-3 max-w-md">
            <MapSearchBox onSelect={handleSearchSelect} />
          </div>
        </div>
      </div>

      <MapContainer
        center={DEFAULT_CENTER}
        zoom={locationGranted ? 13 : 6}
        scrollWheelZoom={!isTouchDevice}
        wheelPxPerZoomLevel={140}
        zoomControl={false}
        dragging={!isTouchDevice}
        touchZoom="center"
        className="flex-1 min-h-0 z-0"
        style={{ zIndex: 0 }}
      >
          <TileLayer
            url={TILE_URL}
            attribution={TILE_ATTRIBUTION}
          />

          <MapUpdater center={userLocation} enabled={locationGranted} />
          <DefaultSpainViewController enabled={!locationGranted} />
          <LocateMeController target={locateMeTarget} />
          <SearchFlyToController target={searchTarget} />

          <GasMapController
            onMarkersUpdate={setMarkers}
            onLoading={setLoading}
            onZoomChange={setMapZoom}
          />

          {locationGranted && (
            <Marker position={userLocation} icon={userLocationIcon}>
              <Popup>
                <div className="p-2 text-center">
                  <p className="font-semibold text-[#000C74]">{t("map.yourLocation")}</p>
                </div>
              </Popup>
            </Marker>
          )}

          {searchMarker && (
            <Marker position={[searchMarker.lat, searchMarker.lng]} icon={searchLocationIcon}>
              <Popup>
                <div className="p-1 text-center">
                  <p className="font-semibold text-[#000C74]">{searchMarker.name}</p>
                  {searchMarker.address && (
                    <p className="text-xs text-gray-500 mt-0.5">{searchMarker.address}</p>
                  )}
                </div>
              </Popup>
            </Marker>
          )}

          {clusterMarkers.map((cluster) => (
            <ClusterCircle
              key={`cluster-${cluster.latitude}-${cluster.longitude}-${cluster.count}`}
              marker={cluster}
            />
          ))}

          {stationMarkers.map((g) => (
            <Marker
              key={g.station.IDEESS}
              position={[g.station.Latitud, g.station.Longitud]}
              icon={createIcon(
                showBrandLogos ? getBrandIcon(g.station["Rótulo"] ?? (g.station as any).Rotulo) : null,
                g.station["Rótulo"] ?? (g.station as any).Rotulo
              )}
              eventHandlers={{
                click: () => setSelectedId(g.station.IDEESS),
              }}
            />
          ))}
      </MapContainer>

      {/* Botón centrar en mi ubicación */}
      <button
        onClick={handleLocateMe}
        className="absolute bottom-6 right-4 z-600 w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center border border-gray-200 hover:bg-gray-50 active:scale-95 transition"
        aria-label="Centrar en mi ubicación"
        title="Centrar en mi ubicación"
      >
        {locatingMe
          ? <div className="w-4 h-4 border-2 border-[#000C74] border-t-transparent rounded-full animate-spin" />
          : <LuLocateFixed size={18} className={locationGranted ? "text-[#000C74]" : "text-gray-500"} />
        }
      </button>

      {loading && (
        <div className="absolute bottom-24 right-4 z-500 pointer-events-none">
          <div className="bg-white/95 backdrop-blur-sm rounded-full px-3 py-1.5 shadow-lg flex items-center gap-2 border border-gray-100">
            <div className="animate-spin h-4 w-4 border-2 border-[#000C74] border-t-transparent rounded-full shrink-0" />
            <span className="text-xs text-gray-600 font-medium">{t("map.loadingMap")}</span>
          </div>
        </div>
      )}

      <div className="absolute bottom-2 left-2 z-500 max-w-[60%] pointer-events-none">
        <DataFreshness className="bg-white/90 rounded px-2 py-0.5 shadow-sm" />
      </div>

      {/* Drawer de detalle */}
      <GasolineraDrawer
        ideess={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}

