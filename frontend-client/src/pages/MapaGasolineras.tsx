import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { LuArrowDownUp, LuLocateFixed, LuLoaderCircle, LuSearchX, LuX } from "react-icons/lu";
import { fetchGasMarkers, type GasMarker } from "../api/gasolineras";
import type { GeocodingLocation } from "../api/geocoding";
import MapSearchBox from "../components/MapSearchBox";
import DataFreshness from "../components/DataFreshness";
import BottomSheet from "../components/map/BottomSheet";
import FilterPanel from "../components/map/FilterPanel";
import StationCard, { type StationCardData } from "../components/map/StationCard";
import StationDetail, { StationDetailHeader } from "../components/map/StationDetail";
import { clusterIcon, searchPinIcon, stationPinIcon, userLocationIcon } from "../components/map/mapIcons";
import type { SheetSnap } from "../components/map/sheetSnap";
import { BRANDS, getBrandByRotulo } from "../data/brands";
import { useSharedFilters } from "../hooks/useSharedFilters";
import { useBrandPreferences } from "../hooks/useBrandPreferences";
import {
  brandIdOf, computeTiers, distanceKm, formatPrice, getFuel, parsePrice, priceOf,
  stationRotulo, tierOf, usesClusterMarkers, zoomForStationCount, STATION_MIN_ZOOM, type FuelId,
} from "../lib/stations";
import { brandQuery, parsePriceParam, readSavedFuel } from "../lib/filterParams";
import { isInsideBounds, visibleRect, type GeoBounds } from "../lib/visibleArea";

const getBrandById = (id: string) => BRANDS.find((b) => b.id === id);

const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL
  ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION
  ?? "&copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors";

const SPAIN_BOUNDS: [[number, number], [number, number]] = [[35.7, -9.7], [43.9, 3.4]];
const DEFAULT_CENTER: [number, number] = [40.2, -3.5];
const PIN_FULL_ZOOM = 15;
const START_ZOOM = 14;

const GEO_STORAGE_KEY = "gas_last_location";

type StationRecord = Record<string, unknown> & { IDEESS: string; Latitud: number; Longitud: number };
type StationMarker = { type: "station"; station: StationRecord };
type ClusterMarker = { type: "cluster"; latitude: number; longitude: number; count: number; min_precio?: string; min_precio_95_e5?: string };

/** Precio mínimo de un cluster; min_precio_95_e5 solo como respaldo de respuestas antiguas. */
const clusterPrice = (c: ClusterMarker) => parsePrice(c.min_precio) ?? parsePrice(c.min_precio_95_e5);

function readSavedLocation(): [number, number] | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(GEO_STORAGE_KEY) ?? "null") as unknown;
    if (Array.isArray(parsed) && typeof parsed[0] === "number" && typeof parsed[1] === "number") {
      return [parsed[0], parsed[1]];
    }
  } catch { /* sin ubicación guardada */ }
  return null;
}

interface ViewportState {
  zoom: number;
  loading: boolean;
  /** Cuántas cargas han terminado: permite esperar a la primera respuesta real. */
  loads: number;
}

/** Pide al servidor lo que hay en pantalla cada vez que el mapa deja de moverse. */
function ViewportLoader({
  onMarkers,
  onViewport,
  onError,
  retrySeq,
  widenSeq,
  query,
}: Readonly<{
  onMarkers: (markers: GasMarker[]) => void;
  onViewport: Dispatch<SetStateAction<ViewportState>>;
  onError: (failed: boolean) => void;
  retrySeq: number;
  widenSeq: number;
  /** Combustible y filtros que aplica el servidor. Debe venir memorizado. */
  query: { fuel: FuelId; marcas?: string; precio_max?: number };
}>) {
  const map = useMap();
  const seqRef = useRef(0);
  const queryRef = useRef(query);

  const load = useCallback(async () => {
    const seq = ++seqRef.current;
    const bounds = map.getBounds();
    const ne = bounds.getNorthEast();
    const sw = bounds.getSouthWest();
    const zoom = map.getZoom();
    const latPad = Math.max(0.01, (ne.lat - sw.lat) * 0.15);
    const lonPad = Math.max(0.01, (ne.lng - sw.lng) * 0.15);
    onViewport((prev) => ({ ...prev, zoom, loading: true }));
    try {
      const markers = await fetchGasMarkers({
        lat_ne: Math.min(90, ne.lat + latPad),
        lon_ne: Math.min(180, ne.lng + lonPad),
        lat_sw: Math.max(-90, sw.lat - latPad),
        lon_sw: Math.max(-180, sw.lng - lonPad),
        zoom,
        ...queryRef.current,
      });
      if (seq === seqRef.current) {
        onMarkers(markers);
        onError(false);
      }
    } catch (error) {
      // Se conservan los marcadores anteriores: un fallo no debe vaciar el mapa.
      console.error("No se pudieron cargar las gasolineras del mapa", error);
      if (seq === seqRef.current) onError(true);
    } finally {
      if (seq === seqRef.current) onViewport((prev) => ({ zoom, loading: false, loads: prev.loads + 1 }));
    }
  }, [map, onMarkers, onViewport, onError]);

  useEffect(() => {
    map.whenReady(() => {
      map.invalidateSize();
      globalThis.requestAnimationFrame(() => void load());
    });
  }, [map, load]);

  useEffect(() => {
    if (retrySeq > 0) void load();
  }, [retrySeq, load]);

  // Cambiar combustible o filtros pide otra vez, sin una petición por cada tecla del precio.
  useEffect(() => {
    if (queryRef.current === query) return;
    const timer = setTimeout(() => {
      queryRef.current = query;
      void load();
    }, 300);
    return () => clearTimeout(timer);
  }, [query, load]);

  useEffect(() => {
    if (widenSeq > 0) map.setZoom(map.getZoom() - 1);
  }, [widenSeq, map]);

  useEffect(() => {
    const onResize = () => map.invalidateSize();
    globalThis.addEventListener("resize", onResize);
    return () => globalThis.removeEventListener("resize", onResize);
  }, [map]);

  useMapEvents({ moveend: () => void load() });
  return null;
}

interface FlyRequest {
  coords: [number, number];
  zoom?: number;
  seq: number;
  /** Descentra el destino para que quede en la parte visible del mapa, no bajo la hoja. */
  avoidSheet?: boolean;
}

/** Desplazamiento en píxeles del centro para que un punto quede libre de la hoja inferior o del panel lateral. */
function sheetOffset(): [number, number] {
  if (globalThis.matchMedia("(min-width: 768px)").matches) return [-208, 0];
  return [0, Math.round(globalThis.innerHeight * 0.2)];
}

/** Vuela a donde se pida; el contador permite repetir el mismo destino. */
function FlyController({ request }: Readonly<{ request: FlyRequest | null }>) {
  const map = useMap();
  const lastSeq = useRef(0);
  useEffect(() => {
    if (!request || request.seq === lastSeq.current) return;
    lastSeq.current = request.seq;
    const zoom = request.zoom ?? Math.max(map.getZoom(), 15);
    let target = L.latLng(request.coords);
    if (request.avoidSheet) {
      const [dx, dy] = sheetOffset();
      target = map.unproject(map.project(target, zoom).add([dx, dy]), zoom);
    }
    map.flyTo(target, zoom, { duration: 0.9 });
  }, [request, map]);
  return null;
}

function SpainView({ enabled }: Readonly<{ enabled: boolean }>) {
  const map = useMap();
  useEffect(() => {
    if (enabled) map.fitBounds(SPAIN_BOUNDS, { padding: [24, 24] });
  }, [enabled, map]);
  return null;
}

/**
 * Ajusta el zoom una sola vez tras abrir el mapa en tu ubicación: si alrededor hay pocas
 * gasolineras (carretera, pueblo) se aleja hasta encontrar algunas.
 */
function AdaptiveZoom({
  armed,
  stationCount,
  loading,
  loads,
  onDone,
}: Readonly<{ armed: boolean; stationCount: number; loading: boolean; loads: number; onDone: () => void }>) {
  const map = useMap();
  const steps = useRef(0);
  useEffect(() => {
    // Hasta que no ha vuelto la primera respuesta, "0 gasolineras" significa "aún no lo sé".
    if (!armed || loading || loads === 0) return;
    // En pleno vuelo desde la vista de España no se toca el zoom: setZoom cortaría el vuelo a medias.
    if (map.getZoom() < STATION_MIN_ZOOM) return;
    const next = zoomForStationCount(map.getZoom(), stationCount);
    if (next !== map.getZoom() && steps.current < 3) {
      steps.current += 1;
      map.setZoom(next, { animate: true });
      return;
    }
    onDone();
  }, [armed, loading, loads, stationCount, map, onDone]);
  return null;
}

/**
 * Informa de los límites geográficos de lo que se ve sin tapar (sin la hoja ni el panel lateral).
 * Se recalcula al mover o hacer zoom, al redimensionar y mientras la hoja se mueve.
 */
function VisibleAreaTracker({ onArea }: Readonly<{ onArea: (bounds: GeoBounds) => void }>) {
  const map = useMap();
  useEffect(() => {
    const sheet = map.getContainer().parentElement?.querySelector<HTMLElement>("section.tg-sheet") ?? null;
    const measure = () => {
      const box = map.getContainer().getBoundingClientRect();
      const sheetBox = sheet?.getBoundingClientRect() ?? null;
      const size = map.getSize();
      const rect = visibleRect(
        size.x,
        size.y,
        sheetBox && { top: sheetBox.top - box.top, right: sheetBox.right - box.left },
        globalThis.matchMedia("(min-width: 768px)").matches,
      );
      const sw = map.containerPointToLatLng(L.point(rect.left, rect.bottom));
      const ne = map.containerPointToLatLng(L.point(rect.right, rect.top));
      onArea({ south: sw.lat, west: sw.lng, north: ne.lat, east: ne.lng });
    };
    measure();
    map.on("moveend zoomend", measure);
    globalThis.addEventListener("resize", measure);
    sheet?.addEventListener("transitionend", measure);
    sheet?.addEventListener("pointermove", measure);
    return () => {
      map.off("moveend zoomend", measure);
      globalThis.removeEventListener("resize", measure);
      sheet?.removeEventListener("transitionend", measure);
      sheet?.removeEventListener("pointermove", measure);
    };
  }, [map, onArea]);
  return null;
}

type SortMode = "price" | "distance";

export default function MapaGasolineras() {
  const { t } = useTranslation();
  const { marcas, esMarcaFavorita, getSocio } = useBrandPreferences();

  const savedLocation = useMemo(() => readSavedLocation(), []);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(savedLocation);
  const [locating, setLocating] = useState(false);

  const [markers, setMarkers] = useState<GasMarker[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [retrySeq, setRetrySeq] = useState(0);
  const [widenSeq, setWidenSeq] = useState(0);
  const [viewport, setViewport] = useState<ViewportState>({ zoom: savedLocation ? START_ZOOM : 6, loading: false, loads: 0 });

  // Filtros compartidos con la lista (?fuel=&brand=&max=). El servidor los aplica.
  const { fuel: chosenFuel, brands, maxText, setParams } = useSharedFilters();
  const fuel: FuelId = chosenFuel ?? readSavedFuel();
  const myBrandIds = useMemo(() => new Set(marcas.map((m) => m.marca)), [marcas]);
  const marcasQuery = brandQuery(brands, marcas.map((m) => m.marca));
  const precioMax = parsePriceParam(maxText);
  const query = useMemo(
    () => ({ fuel, marcas: marcasQuery || undefined, precio_max: precioMax ?? undefined }),
    [fuel, marcasQuery, precioMax],
  );
  const filtered = brands.length > 0 || maxText !== "";
  const clearFilters = useCallback(() => setParams({ brand: null, max: null }), [setParams]);
  const [area, setArea] = useState<GeoBounds | null>(null);
  const handleArea = useCallback((bounds: GeoBounds) => {
    setArea((prev) => (prev && prev.south === bounds.south && prev.west === bounds.west && prev.north === bounds.north && prev.east === bounds.east ? prev : bounds));
  }, []);

  const setFuel = useCallback((next: FuelId) => setParams({ fuel: next }), [setParams]);
  const setBrands = useCallback((next: string[]) => setParams({ brand: next.join(",") }), [setParams]);
  const setMax = useCallback((next: string) => setParams({ max: next }), [setParams]);
  const [sort, setSort] = useState<SortMode>("price");
  const [snap, setSnap] = useState<SheetSnap>("peek");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [fly, setFly] = useState<FlyRequest | null>(savedLocation ? null : null);
  const flySeq = useRef(0);
  const [searchPin, setSearchPin] = useState<GeocodingLocation | null>(null);
  const [adaptArmed, setAdaptArmed] = useState(savedLocation !== null);

  const requestFly = useCallback((coords: [number, number], zoom?: number, avoidSheet = false) => {
    setFly({ coords, zoom, avoidSheet, seq: ++flySeq.current });
  }, []);

  // Ubicación: una lectura rápida al abrir y un seguimiento que solo actualiza si te mueves >100 m.
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    let first = true;
    const remember = (lat: number, lon: number) => {
      localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify([lat, lon]));
      setUserLocation((prev) => {
        if (prev && Math.hypot(lat - prev[0], lon - prev[1]) < 0.001) return prev;
        return [lat, lon];
      });
    };
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        remember(pos.coords.latitude, pos.coords.longitude);
        if (first && !savedLocation) {
          first = false;
          requestFly([pos.coords.latitude, pos.coords.longitude], START_ZOOM);
          setAdaptArmed(true);
        }
      },
      (error) => console.warn("Ubicación no disponible:", error.message),
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 30000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [requestFly, savedLocation]);

  const handleLocate = useCallback(() => {
    if (!("geolocation" in navigator) || locating) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify(coords));
        setUserLocation(coords);
        requestFly(coords, START_ZOOM);
        setAdaptArmed(true);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 },
    );
  }, [locating, requestFly]);

  const handleSearchSelect = useCallback((location: GeocodingLocation) => {
    setSearchPin(location);
    requestFly([location.lat, location.lng], 15);
  }, [requestFly]);

  // ───────── Datos derivados ─────────
  const stations = useMemo(
    () => (markers as unknown as Array<StationMarker | ClusterMarker>).filter((m): m is StationMarker => m.type === "station"),
    [markers],
  );

  const clusters = useMemo(
    () => (markers as unknown as Array<StationMarker | ClusterMarker>).filter((m): m is ClusterMarker => m.type === "cluster"),
    [markers],
  );

  // Solo cuentan las gasolineras cuyo pin se ve: lista, contador, "más barata" y tramos de precio.
  const visibleStations = useMemo(
    () => (area ? stations.filter(({ station }) => isInsideBounds(area, station.Latitud, station.Longitud)) : stations),
    [stations, area],
  );

  const tiers = useMemo(
    () => computeTiers(visibleStations.map(({ station }) => priceOf(station, fuel)).filter((p): p is number => p !== null)),
    [visibleStations, fuel],
  );
  const clusterTiers = useMemo(
    () => computeTiers(clusters.map(clusterPrice).filter((p): p is number => p !== null)),
    [clusters],
  );

  const cards = useMemo(() => {
    const priced = visibleStations.map(({ station }) => {
      const price = priceOf(station, fuel);
      const id = brandIdOf(stationRotulo(station));
      const member: StationCardData["member"] = id && getSocio(id) ? "partner" : id && esMarcaFavorita(id) ? "favorite" : "none";
      return {
        id: station.IDEESS,
        name: stationRotulo(station),
        place: String(station["Municipio"] ?? station["Dirección"] ?? ""),
        price,
        tier: tierOf(price, tiers),
        distanceKm: userLocation ? distanceKm(userLocation[0], userLocation[1], station.Latitud, station.Longitud) : null,
        cheapest: false,
        member,
      } as StationCardData;
    }).filter((c) => c.price !== null);

    const byPrice = [...priced].sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
    if (byPrice[0]) byPrice[0].cheapest = true;
    const sorted = sort === "distance" && userLocation
      ? [...priced].sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
      : byPrice;
    return sorted.slice(0, 80);
  }, [visibleStations, fuel, tiers, sort, userLocation, esMarcaFavorita, getSocio]);

  // Contador sin el tope de 80 de la lista.
  const visibleCount = useMemo(
    () => visibleStations.filter(({ station }) => priceOf(station, fuel) !== null).length,
    [visibleStations, fuel],
  );

  const selected = useMemo(
    () => stations.find(({ station }) => station.IDEESS === selectedId)?.station ?? null,
    [stations, selectedId],
  );
  // Lo que llega manda sobre el zoom: si el servidor devuelve clusters, se dibujan clusters.
  const stationLevel = !usesClusterMarkers(markers, viewport.zoom);
  const compactPins = viewport.zoom < PIN_FULL_ZOOM;

  const selectStation = useCallback((id: string, coords?: [number, number]) => {
    setSelectedId(id);
    setSnap((current) => (current === "peek" ? "half" : current));
    if (coords) requestFly(coords, Math.max(15, viewport.zoom), true);
  }, [requestFly, viewport.zoom]);

  const backToList = useCallback(() => setSelectedId(null), []);
  const adaptDone = useCallback(() => setAdaptArmed(false), []);

  const cheapestHere = cards.find((c) => c.cheapest);
  const fuelLabel = getFuel(fuel).label;

  const sheetHeader = selectedId && selected ? (
    <StationDetailHeader
      ideess={selectedId}
      name={stationRotulo(selected)}
      place={String(selected["Municipio"] ?? "")}
      onBack={backToList}
    />
  ) : (
    <div className="flex items-end justify-between gap-3 px-4 pb-2 pt-2">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[17px] font-extrabold leading-tight text-fg">
          {viewport.loading && <LuLoaderCircle className="h-4 w-4 shrink-0 animate-spin text-fg-muted" aria-label={t("map.loadingMap")} />}
          {stationLevel
            ? t("explore.stationsHere", { count: visibleCount })
            : t("explore.zoomedOut")}
        </h2>
        {stationLevel && cheapestHere ? (
          <p className="text-xs text-fg-muted">
            {t("explore.cheapestIs", { fuel: fuelLabel, price: formatPrice(cheapestHere.price) })}
          </p>
        ) : (
          <DataFreshness className="!text-xs" />
        )}
      </div>
      {stationLevel && userLocation && (
        <button
          type="button"
          onClick={() => setSort((s) => (s === "price" ? "distance" : "price"))}
          className="tg-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface-3 px-3 text-xs font-bold text-fg-2"
          aria-label={t("explore.changeSort")}
        >
          <LuArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
          {sort === "price" ? t("explore.sortPrice") : t("explore.sortDistance")}
        </button>
      )}
    </div>
  );

  return (
    <div className="relative h-dvh w-full overflow-hidden md:h-[calc(100dvh-65px)]">
      <MapContainer
        center={savedLocation ?? DEFAULT_CENTER}
        zoom={savedLocation ? START_ZOOM : 6}
        zoomControl={false}
        scrollWheelZoom
        wheelPxPerZoomLevel={120}
        touchZoom
        className="tg-map-explore absolute inset-0 z-0"
        style={{ zIndex: 0 }}
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <SpainView enabled={!savedLocation && !userLocation} />
        <FlyController request={fly} />
        <ViewportLoader onMarkers={setMarkers} onViewport={setViewport} onError={setLoadError} retrySeq={retrySeq} widenSeq={widenSeq} query={query} />
        <VisibleAreaTracker onArea={handleArea} />
        <AdaptiveZoom armed={adaptArmed} stationCount={visibleCount} loading={viewport.loading} loads={viewport.loads} onDone={adaptDone} />

        {userLocation && <Marker position={userLocation} icon={userLocationIcon} interactive={false} keyboard={false} />}
        {searchPin && <Marker position={[searchPin.lat, searchPin.lng]} icon={searchPinIcon} interactive={false} keyboard={false} />}

        {!stationLevel && clusters.map((cluster) => {
          const price = clusterPrice(cluster);
          return (
            <ClusterMarkerView
              key={`${cluster.latitude}-${cluster.longitude}-${cluster.count}`}
              cluster={cluster}
              price={price}
              tier={tierOf(price, clusterTiers)}
            />
          );
        })}

        {stationLevel && stations.map(({ station }) => {
          const price = priceOf(station, fuel);
          if (price === null) return null;
          const name = stationRotulo(station);
          const id = brandIdOf(name);
          return (
            <Marker
              key={station.IDEESS}
              position={[station.Latitud, station.Longitud]}
              icon={stationPinIcon({
                price,
                tier: tierOf(price, tiers),
                logo: getBrandByRotulo(name)?.logo ?? null,
                name,
                selected: station.IDEESS === selectedId,
                compact: compactPins,
                highlighted: id !== null && myBrandIds.has(id),
              })}
              zIndexOffset={station.IDEESS === selectedId ? 1000 : 0}
              eventHandlers={{ click: () => selectStation(station.IDEESS, [station.Latitud, station.Longitud]) }}
            />
          );
        })}
      </MapContainer>

      {/* Búsqueda con el botón de filtros dentro; solo aparece una etiqueta si hay marca filtrada */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[700] flex flex-col items-start gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:left-[27rem]">
        <div className="pointer-events-auto w-full max-w-xl">
          <MapSearchBox
            variant="floating"
            placeholder={t("explore.searchPlaceholder")}
            onSelect={handleSearchSelect}
            trailing={
              <FilterPanel
                fuel={fuel}
                onFuelChange={setFuel}
                brands={brands}
                onBrandsChange={setBrands}
                maxText={maxText}
                onMaxChange={setMax}
                hasMyBrands={marcas.length > 0}
              />
            }
          />
        </div>
        {filtered && (
          <button
            type="button"
            onClick={clearFilters}
            className="tg-press tg-glass pointer-events-auto inline-flex h-11 items-center gap-1.5 rounded-full pl-3 pr-2 text-xs font-bold text-fg"
            aria-label={t("explore.clearFilters")}
          >
            {[
              brands[0] === "mine" ? t("explore.myBrands") : brands.map((id) => getBrandById(id)?.label ?? id).join(", "),
              precioMax === null ? "" : `≤ ${formatPrice(precioMax)} €`,
            ].filter(Boolean).join(" · ")}
            <LuX className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
          </button>
        )}
        {loadError && (
          <div role="alert" className="tg-glass pointer-events-auto flex items-center gap-2 rounded-full py-1 pl-3 pr-1 text-xs font-semibold text-fg">
            <span>{t("explore.loadError")}</span>
            <button
              type="button"
              onClick={() => setRetrySeq((n) => n + 1)}
              className="tg-press min-h-8 rounded-full bg-(--color-primary) px-3 text-xs font-bold text-white"
            >
              {t("explore.retry")}
            </button>
          </div>
        )}
      </div>

      {/* Acciones del mapa */}
      <div className="absolute right-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+4.25rem)] z-[600] flex flex-col gap-2 md:top-[5.5rem]">
        <button
          type="button"
          onClick={handleLocate}
          aria-label={t("explore.locateMe")}
          className="tg-press tg-glass grid h-12 w-12 place-items-center rounded-full text-(--color-primary)"
        >
          {locating ? <LuLoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : <LuLocateFixed className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      <BottomSheet snap={snap} onSnapChange={setSnap} header={sheetHeader} label={t("explore.sheetLabel")}>
        {selectedId ? (
          <StationDetail ideess={selectedId} fuel={fuel} />
        ) : stationLevel ? (
          cards.length === 0 && viewport.loading ? (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((i) => <div key={i} className="h-[4.75rem] animate-pulse rounded-2xl bg-line/70" />)}
            </div>
          ) : cards.length > 0 ? (
            <ul className="space-y-2 pb-2">
              {cards.map((card) => (
                <li key={card.id}>
                  <StationCard
                    data={card}
                    selected={false}
                    onSelect={(id) => {
                      const s = stations.find(({ station }) => station.IDEESS === id)?.station;
                      selectStation(id, s ? [s.Latitud, s.Longitud] : undefined);
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid place-items-center gap-3 py-10 text-center">
              <LuSearchX className="h-8 w-8 text-fg-muted" aria-hidden="true" />
              <p className="text-sm text-fg-muted">{t("explore.noStations")}</p>
              <button
                type="button"
                onClick={() => (filtered ? clearFilters() : setWidenSeq((n) => n + 1))}
                className="tg-press min-h-11 rounded-full bg-(--color-primary) px-4 py-2 text-sm font-bold text-white"
              >
                {t(filtered ? "explore.clearFilters" : "explore.widenArea")}
              </button>
            </div>
          )
        ) : (
          <div className="grid gap-3 py-4 text-center">
            <p className="text-sm text-fg-muted">{t("explore.zoomHint")}</p>
            <button
              type="button"
              onClick={handleLocate}
              className="tg-press mx-auto inline-flex min-h-12 items-center gap-2 rounded-2xl bg-(--color-primary) px-5 text-sm font-bold text-white"
            >
              <LuLocateFixed className="h-4 w-4" aria-hidden="true" />
              {t("explore.nearMe")}
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

function ClusterMarkerView({
  cluster,
  price,
  tier,
}: Readonly<{ cluster: ClusterMarker; price: number | null; tier: ReturnType<typeof tierOf> }>) {
  const map = useMap();
  const icon = useMemo(() => clusterIcon(cluster.count, price, tier), [cluster.count, price, tier]);
  return (
    <Marker
      position={[cluster.latitude, cluster.longitude]}
      icon={icon}
      eventHandlers={{
        click: () => map.flyTo([cluster.latitude, cluster.longitude], Math.min(map.getZoom() + 2, 16), { duration: 0.6 }),
      }}
    />
  );
}
