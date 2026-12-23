import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from 'react-i18next';
import DataFreshness from '../components/DataFreshness';
import StationList from "../components/StationList";
import StationListCard from "../components/StationListCard";
import type { StationCardData } from "../components/map/StationCard";
import { getGasolinerasCercaOrdenadas, getGasolinerasTodas, type ServerSort } from "../api/nearby";
import { useAuth } from "../contexts/AuthContext";
import { useLocationContext } from "../contexts/LocationContext";
import { BRANDS, getBrandByRotulo } from "../data/brands";
import { useBrandPreferences } from "../hooks/useBrandPreferences";
import { computeTiers, FUELS, getFuel, parsePrice, tierOf, type FuelId } from "../lib/stations";

const MARCAS_POPULARES = BRANDS.map(b => ({ nombre: b.label, color: b.color }));
const FUEL_IDS = FUELS.map(f => f.id);

const GASOLINERAS_CACHE_KEY = "gasolineras:list:v2";
const CACHE_MAX_AGE_MS = 8 * 60 * 1000;
const KM_DEFAULT = 50;
const KM_MIN = 1;
const KM_MAX = 200;

const asText = (value: unknown): string => (typeof value === "string" ? value : "");
const asNumber = (value: unknown): number | null => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
        const parsed = Number.parseFloat(value.replace(",", "."));
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
};

const toRadians = (value: number) => (value * Math.PI) / 180;
const calcDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const r = 6371;
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
    return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const normalizeGasolinera = (g: any) => {
    const rotulo = g?.["Rótulo"] ?? g?.Rotulo ?? "";
    const direccion = g?.["Dirección"] ?? g?.Direccion ?? "";
    return {
        ...g,
        "Rótulo": asText(rotulo),
        Rotulo: asText(rotulo),
        "Dirección": asText(direccion),
        Direccion: asText(direccion),
        Provincia: asText(g?.Provincia),
        Municipio: asText(g?.Municipio),
    };
};

/** Combustible guardado en el perfil ("Precio Gasoleo B", etc.) a nuestro id; null si no se reconoce. */
const fuelFromPreference = (pref?: string | null): FuelId | null => {
    if (!pref) return null;
    if (pref.includes("98")) return "g98";
    if (pref.includes("Premium")) return "dieselPlus";
    if (pref.includes("Gasoleo")) return "diesel";
    if (pref.includes("95")) return "g95";
    return null;
};

/** Estado de la pantalla en la URL. Lo que no se pasa usa el valor por defecto; lo inválido se ignora. */
function readParams(sp: URLSearchParams, prefFuel: FuelId) {
    const fuelParam = sp.get("fuel");
    const kmRaw = sp.get("km");
    const km = kmRaw !== null && /^\d+$/.test(kmRaw) ? Number(kmRaw) : NaN;
    const brandNames = MARCAS_POPULARES.map(m => m.nombre);
    return {
        fuel: (FUEL_IDS as string[]).includes(fuelParam ?? "") ? (fuelParam as FuelId) : prefFuel,
        sort: (sp.get("sort") === "distance" ? "distance" : "price") as "distance" | "price",
        km: Number.isInteger(km) && km >= KM_MIN && km <= KM_MAX ? km : KM_DEFAULT,
        brands: (sp.get("brand") ?? "").split(",").filter(b => brandNames.includes(b)),
        provincia: sp.get("provincia")?.trim() ?? "",
        municipio: sp.get("municipio")?.trim() ?? "",
    };
}

type LocStatus = "pending" | "ready" | "none";

export default function Gasolineras() {
    const { t } = useTranslation();
    const { user, isAuthenticated } = useAuth();
    const { location: ctxLocation } = useLocationContext();
    const { marcas: marcasFavoritas, esMarcaFavorita, getSocio } = useBrandPreferences();
    const [searchParams, setSearchParams] = useSearchParams();

    const prefFuel = fuelFromPreference(user?.combustible_favorito) ?? "g95";
    const params = useMemo(() => readParams(searchParams, prefFuel), [searchParams, prefFuel]);
    const { fuel, sort, km, brands, provincia, municipio } = params;
    const fuelDef = getFuel(fuel);

    // Escribe en la URL con replace; null borra el parámetro (valor por defecto).
    const updateParams = useCallback((patch: Record<string, string | null>) => {
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            for (const [k, v] of Object.entries(patch)) {
                if (v === null || v === "") next.delete(k); else next.set(k, v);
            }
            return next;
        }, { replace: true });
    }, [setSearchParams]);

    // Ubicación: la del contexto si existe; si no, una petición de geolocalización al entrar.
    const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(ctxLocation ?? null);
    const [locStatus, setLocStatus] = useState<LocStatus>(ctxLocation ? "ready" : "pending");
    const [usarCercania, setUsarCercania] = useState(true);
    const lat = userLocation?.lat ?? null;
    const lon = userLocation?.lon ?? null;
    const nearby = locStatus === "ready" && usarCercania && lat !== null && lon !== null;

    useEffect(() => {
        if (locStatus !== "pending") return;
        if (!navigator.geolocation) { setLocStatus("none"); return; }
        navigator.geolocation.getCurrentPosition(
            (pos) => { setUserLocation({ lat: pos.coords.latitude, lon: pos.coords.longitude }); setLocStatus("ready"); },
            () => setLocStatus("none"),
            { enableHighAccuracy: false, maximumAge: 30_000, timeout: 10_000 }
        );
    }, [locStatus]);

    const pedirUbicacion = (onOk: () => void) => {
        if (locStatus === "ready" && userLocation) { onOk(); return; }
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(
            (pos) => { setUserLocation({ lat: pos.coords.latitude, lon: pos.coords.longitude }); setLocStatus("ready"); setUsarCercania(true); onOk(); },
            () => setLocStatus("none"),
            { timeout: 5000 }
        );
    };

    // El slider de km dispara muchas veces; la petición espera a que se pare.
    const [kmQ, setKmQ] = useState(km);
    useEffect(() => {
        const timer = setTimeout(() => setKmQ(km), 300);
        return () => clearTimeout(timer);
    }, [km]);

    const [stations, setStations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    // Lo que se pide al servidor: con ubicación, fuel/orden/km; sin ella, el listado completo.
    const serverFuel = nearby ? fuel : null;
    const serverSort: ServerSort | null = nearby ? sort : null;
    useEffect(() => {
        if (locStatus === "pending") return;
        const key = nearby ? `cerca:${lat}:${lon}:${kmQ}:${serverFuel}:${serverSort}` : "todas";
        try {
            const raw = sessionStorage.getItem(GASOLINERAS_CACHE_KEY);
            const cached = raw ? JSON.parse(raw) as { ts: number; key: string; data: any[] } : null;
            if (cached && cached.key === key && Date.now() - cached.ts < CACHE_MAX_AGE_MS && Array.isArray(cached.data)) {
                setStations(cached.data);
                setLoading(false);
            } else {
                setLoading(true);
            }
        } catch { setLoading(true); }

        const ctrl = new AbortController();
        const req = nearby && lat !== null && lon !== null && serverFuel && serverSort
            ? getGasolinerasCercaOrdenadas({ lat, lon, km: kmQ, fuel: serverFuel, sort: serverSort, signal: ctrl.signal })
            : getGasolinerasTodas(ctrl.signal);
        req.then((list) => {
            if (ctrl.signal.aborted) return;
            const data = list.map(normalizeGasolinera);
            setStations(data);
            try { sessionStorage.setItem(GASOLINERAS_CACHE_KEY, JSON.stringify({ ts: Date.now(), key, data })); } catch { /* cuota llena: sin caché */ }
        }).catch((error) => {
            if (!ctrl.signal.aborted) console.error('No se pudo cargar el listado de gasolineras', error);
        }).finally(() => {
            if (!ctrl.signal.aborted) setLoading(false);
        });
        return () => ctrl.abort();
    }, [locStatus, nearby, lat, lon, kmQ, serverFuel, serverSort]);

    // Filtros de texto y precio: siguen en cliente, sobre lo que devuelve la petición.
    const [nombre, setNombre] = useState("");
    const [precioMax, setPrecioMax] = useState("");
    const [soloConPrecio, setSoloConPrecio] = useState(true);
    const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
    const [showProvinciaDropdown, setShowProvinciaDropdown] = useState(false);
    const [showMunicipioDropdown, setShowMunicipioDropdown] = useState(false);

    useEffect(() => {
        const handleClickOutside = () => {
            setShowProvinciaDropdown(false);
            setShowMunicipioDropdown(false);
        };
        document.addEventListener('click', handleClickOutside);
        return () => document.removeEventListener('click', handleClickOutside);
    }, []);

    const getDistanceKm = useCallback((g: any): number | null => {
        const direct = asNumber(g?.distancia_km);
        if (direct !== null) return direct;
        if (lat === null || lon === null) return null;
        const sLat = asNumber(g?.Latitud ?? g?.latitud);
        const sLon = asNumber(g?.Longitud ?? g?.longitud);
        if (sLat === null || sLon === null) return null;
        return calcDistanceKm(lat, lon, sLat, sLon);
    }, [lat, lon]);

    const provinciasUnicas = [...new Set(stations.map(g => asText(g.Provincia)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const municipiosUnicas = [...new Set(
        stations
            .filter(g => !provincia || asText(g.Provincia).toLowerCase().includes(provincia.toLowerCase()))
            .map(g => asText(g.Municipio))
            .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b));

    // Sin ubicación el listado es completo, así que se ordena por precio aquí; con ubicación manda el servidor.
    const filtered = useMemo(() => {
        let r = stations;
        if (provincia) r = r.filter(g => asText(g.Provincia).toLowerCase().includes(provincia.toLowerCase()));
        if (municipio) r = r.filter(g => asText(g.Municipio).toLowerCase().includes(municipio.toLowerCase()));
        if (nombre.trim()) r = r.filter(g => asText(g["Rótulo"] ?? g.Rotulo).toLowerCase().includes(nombre.toLowerCase()));
        if (brands.length > 0) r = r.filter(g => brands.some(m => asText(g["Rótulo"] ?? g.Rotulo).toLowerCase().includes(m.toLowerCase())));
        if (precioMax.trim()) {
            const maxP = Number.parseFloat(precioMax);
            if (!Number.isNaN(maxP)) r = r.filter(g => { const p = parsePrice(g[fuelDef.field]); return p !== null && p <= maxP; });
        }
        if (soloConPrecio) r = r.filter(g => parsePrice(g[fuelDef.field]) !== null);
        if (!nearby) {
            r = [...r].sort((a, b) => (parsePrice(a[fuelDef.field]) ?? Infinity) - (parsePrice(b[fuelDef.field]) ?? Infinity));
        }
        return r;
    }, [stations, provincia, municipio, nombre, brands, precioMax, soloConPrecio, fuelDef.field, nearby]);

    const effectiveSort: "distance" | "price" = nearby ? sort : "price";

    // Tarjetas de la lista (mismo nivel de precio que el mapa: terciles de lo visible).
    // Destacadas: marcas favoritas del usuario, socios primero, sin alterar el orden elegido.
    const { cards, destacadas } = useMemo(() => {
        const prices = filtered.map(g => parsePrice(g[fuelDef.field])).filter((p): p is number => p !== null);
        const tiers = computeTiers(prices);
        const toCard = (g: any): StationCardData => {
            const name = asText(g["Rótulo"] ?? g.Rotulo);
            const price = parsePrice(g[fuelDef.field]);
            const brandId = getBrandByRotulo(name)?.id;
            return {
                id: String(g.IDEESS),
                name,
                place: [asText(g.Municipio), asText(g.Provincia)].filter(Boolean).join(", "),
                price,
                tier: tierOf(price, tiers),
                distanceKm: getDistanceKm(g),
                cheapest: false,
                member: brandId && getSocio(brandId) ? "partner" : brandId && esMarcaFavorita(brandId) ? "favorite" : "none",
            };
        };
        const list = filtered.map(toCard);
        let cheapest: StationCardData | null = null;
        for (const card of list) {
            if (card.price !== null && (cheapest === null || card.price < (cheapest.price ?? Infinity))) cheapest = card;
        }
        if (cheapest) cheapest.cheapest = true;
        const destacadasList = isAuthenticated && marcasFavoritas.length > 0
            ? list
                .filter(card => card.member !== "none")
                .sort((a, b) => Number(b.member === "partner") - Number(a.member === "partner"))
                .slice(0, 4)
            : [];
        return { cards: list, destacadas: destacadasList };
    }, [filtered, fuelDef.field, getDistanceKm, isAuthenticated, marcasFavoritas, esMarcaFavorita, getSocio]);

    const limpiarFiltros = () => {
        updateParams({ provincia: null, municipio: null, brand: null, km: null });
        setNombre(""); setPrecioMax(""); setSoloConPrecio(true);
        setUsarCercania(false);
    };

    const toggleMarca = (marca: string) => {
        const next = brands.includes(marca) ? brands.filter(m => m !== marca) : [...brands, marca];
        updateParams({ brand: next.length > 0 ? next.join(",") : null });
    };

    const setKm = (value: number) => {
        updateParams({ km: Number.isInteger(value) && value >= KM_MIN && value <= KM_MAX && value !== KM_DEFAULT ? String(value) : null });
    };

    const activeFiltersCount = [provincia, municipio, nombre, precioMax].filter(Boolean).length + brands.length + (nearby ? 1 : 0);

    const ordenarPorPrecio = () => updateParams({ sort: null });

    const ordenarPorCercania = () => {
        pedirUbicacion(() => {
            setUsarCercania(true);
            updateParams({ sort: "distance" });
        });
    };

    const renderTableContent = () => {
        if (loading) {
            return (
                <div className="text-center py-12">
                    <div className="space-y-3 animate-pulse">
                        <div className="mx-auto h-4 w-56 rounded-full bg-[#DCE0FF]" />
                        <div className="mx-auto h-3 w-40 rounded-full bg-[#E8EBFF]" />
                        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl mx-auto">
                            {["a", "b", "c", "d"].map(k => <div key={k} className="h-20 rounded-xl border border-[#D9DBF2] bg-white/80" />)}
                        </div>
                    </div>
                    <p className="text-sm text-gray-500 mt-4">{t('gasStations.loadingStations')}</p>
                </div>
            );
        }
        if (filtered.length === 0) {
            const widerKm = Math.min(KM_MAX, km * 2);
            return (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-5 py-10 text-center">
                    <p className="text-lg font-semibold text-slate-900">
                        {t('gasStations.noStationsWithFuel', { fuel: fuelDef.label })}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">{t('gasStations.noResultsHint')}</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                        {activeFiltersCount > 0 && (
                            <button
                                type="button"
                                onClick={limpiarFiltros}
                                className="min-h-11 rounded-xl bg-(--color-primary) px-4 text-sm font-semibold text-white transition-[background-color,transform] duration-150 ease-(--tg-ease) hover:bg-(--color-primary-strong) active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
                            >
                                {t('gasStations.clearFilters')}
                            </button>
                        )}
                        {nearby && km < KM_MAX && (
                            <button
                                type="button"
                                onClick={() => setKm(widerKm)}
                                className="min-h-11 rounded-xl border border-[#C8CAEE] px-4 text-sm font-semibold text-(--color-primary) transition-[background-color,transform] duration-150 ease-(--tg-ease) hover:bg-[#F8F9FF] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
                            >
                                {t('gasStations.widenSearch', { km: widerKm })}
                            </button>
                        )}
                    </div>
                </div>
            );
        }
        return <StationList cards={cards} fuelField={fuelDef.field} />;
    };

    return (
        <div className="max-w-7xl mx-auto px-4 py-4 md:py-6">

            {/* TÍTULO + VER FAVORITAS */}
            <div className="mb-4 md:mb-5 flex items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl md:text-3xl font-semibold text-[#0f172a] mb-1 tracking-tight">
                        {t('gasStations.title')}
                    </h1>
                    <p className="text-sm md:text-base text-gray-500">
                        {t('gasStations.subtitle')}
                    </p>
                    <DataFreshness className="mt-1" />
                </div>
                <Link
                    to="/favoritos"
                    className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-red-50 hover:border-red-200 hover:text-red-600 transition-[color,background-color,border-color] duration-150 ease-(--tg-ease) whitespace-nowrap"
                >
                    <svg className="w-4 h-4 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                    </svg>
                    <span className="hidden sm:inline">{t('gasStations.yourFavorites')}</span>
                    <span className="sm:hidden">{t('gasStations.favoritesShort')}</span>
                </Link>
            </div>

            {/* BARRA DE CONTROL */}
            <div className="bg-white shadow-sm border border-gray-200 rounded-xl p-3 mb-5">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-gray-900">
                            {filtered.length} {t('gasStations.foundStations')}
                        </span>
                        <span className="text-xs font-semibold text-(--color-primary) bg-[#EEF0FF] px-2.5 py-1 rounded-full">
                            {fuelDef.label}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setFiltrosAbiertos(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 transition"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                            </svg>
                            {t('common.filter')}
                            {activeFiltersCount > 0 && (
                                <span className="ml-0.5 px-1.5 py-0.5 bg-(--color-primary) text-white text-[10px] font-semibold rounded-full leading-none">
                                    {activeFiltersCount}
                                </span>
                            )}
                        </button>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={ordenarPorPrecio}
                                aria-pressed={effectiveSort === "price"}
                                className={`px-3 py-2 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                                    effectiveSort === "price"
                                        ? "bg-gray-900 text-white shadow-sm"
                                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                                }`}
                            >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
                                </svg>
                                {t('gasStations.sortByPrice')}
                            </button>

                            <button
                                type="button"
                                onClick={ordenarPorCercania}
                                aria-pressed={effectiveSort === "distance"}
                                className={`px-3 py-2 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                                    effectiveSort === "distance"
                                        ? "bg-(--color-primary) text-white shadow-sm"
                                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                                }`}
                                title={locStatus === "ready" ? t('gasStations.sortByProximity') : t('gasStations.sortByProximityDisabled')}
                            >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                                </svg>
                                {t('gasStations.sortByProximity')}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* DESTACADAS: gasolineras de tus marcas favoritas dentro de los resultados actuales */}
            {!loading && destacadas.length > 0 && (
                <div className="mb-5">
                    <p className="text-sm font-semibold text-gray-900 mb-2.5 flex items-center gap-1.5">
                        <svg className="w-4 h-4 text-(--color-primary)" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.958a1 1 0 00.95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.367 2.446a1 1 0 00-.363 1.118l1.287 3.957c.3.922-.755 1.688-1.538 1.118l-3.367-2.445a1 1 0 00-1.176 0l-3.367 2.445c-.783.57-1.838-.196-1.538-1.118l1.287-3.957a1 1 0 00-.363-1.118L2.063 9.385c-.784-.57-.38-1.81.588-1.81h4.162a1 1 0 00.951-.69l1.285-3.958z" />
                        </svg>
                        {t('gasStations.highlightedForYou')}
                    </p>
                    <ul className="-mx-1 flex list-none gap-3 overflow-x-auto p-0 px-1 pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
                        {destacadas.map((card) => (
                            <li key={card.id} className="w-64 shrink-0 sm:w-auto">
                                <StationListCard data={card} />
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* LISTA */}
            <div className="min-h-[580px]">
                {renderTableContent()}
            </div>

            {/* ── MODAL DE FILTROS ── */}
            {filtrosAbiertos && (
                <>
                    {/* Backdrop */}
                    <button
                        type="button"
                        className="fixed inset-0 bg-black/40 z-40 backdrop-blur-[2px] cursor-default"
                        onClick={() => setFiltrosAbiertos(false)}
                        aria-label={t('common.close')}
                    />

                    {/* Panel – bottom sheet en móvil, modal centrado en desktop */}
                    <div className="fixed bottom-0 left-0 right-0 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[600px] bg-white rounded-t-2xl md:rounded-2xl shadow-2xl z-50 flex flex-col max-h-[88dvh] md:max-h-[82vh] overflow-hidden">

                        {/* Header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
                            <div className="flex items-center gap-2">
                                <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                                </svg>
                                <h3 className="font-semibold text-gray-900">{t('common.filter')}</h3>
                                {activeFiltersCount > 0 && (
                                    <span className="px-2 py-0.5 bg-(--color-primary) text-white text-xs font-semibold rounded-full">
                                        {activeFiltersCount}
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-3">
                                {activeFiltersCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={limpiarFiltros}
                                        className="text-sm text-gray-500 hover:text-gray-800 font-medium transition"
                                    >
                                        {t('gasStations.clearFilters')}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setFiltrosAbiertos(false)}
                                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-100 transition"
                                    aria-label={t('common.close')}
                                >
                                    <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        {/* Body – scrollable */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-5">

                            {/* COMBUSTIBLE */}
                            <div>
                                <label htmlFor="combustible-select" className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                                    </svg>
                                    {t('filter.fuelType')}
                                </label>
                                <select
                                    id="combustible-select"
                                    value={fuel}
                                    onChange={(e) => updateParams({ fuel: e.target.value })}
                                    className="w-full border border-gray-300 focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary)/20 rounded-xl px-4 py-3 outline-none transition bg-white font-medium text-gray-900"
                                >
                                    <option value="g95">{t('fuel.gasoline95')}</option>
                                    <option value="g98">{t('fuel.gasoline98')}</option>
                                    <option value="diesel">{t('fuel.dieselA')}</option>
                                    <option value="dieselPlus">{t('fuel.dieselPremium')}</option>
                                </select>
                            </div>

                            {/* CERCANIA */}
                            <div className="rounded-xl border border-[#E5E7F9] bg-[#FCFCFF] p-4">
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                                    <p className="text-sm font-semibold text-gray-700">{t('gasStations.nearbyFilter')}</p>
                                    <label className="flex items-center gap-2 text-sm text-gray-600 font-medium">
                                        <input
                                            type="checkbox"
                                            checked={nearby}
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    pedirUbicacion(() => setUsarCercania(true));
                                                } else {
                                                    setUsarCercania(false);
                                                }
                                            }}
                                            className="w-4 h-4 text-(--color-primary) rounded border-gray-300 focus:ring-(--color-primary)"
                                        />
                                        {t('gasStations.useNearby')}
                                    </label>
                                </div>

                                <div className={`grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-3 ${!nearby ? "opacity-50" : ""}`}>
                                    <div>
                                        <label htmlFor="radio-range" className="block text-xs font-semibold text-gray-500 mb-1">
                                            {t('gasStations.radiusKm')}
                                        </label>
                                        <input
                                            id="radio-range"
                                            type="range"
                                            min={5}
                                            max={KM_MAX}
                                            step={5}
                                            value={km}
                                            onChange={(e) => setKm(Number(e.target.value))}
                                            disabled={!nearby}
                                            className="w-full"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="radio-input" className="block text-xs font-semibold text-gray-500 mb-1">
                                            km
                                        </label>
                                        <input
                                            id="radio-input"
                                            type="number"
                                            min={KM_MIN}
                                            max={KM_MAX}
                                            step={1}
                                            value={km}
                                            onChange={(e) => setKm(Number(e.target.value))}
                                            disabled={!nearby}
                                            className="w-full border border-[#C8CAEE] focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary)/20 rounded-xl px-3 py-2 outline-none transition"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
                                    <button
                                        type="button"
                                        onClick={() => pedirUbicacion(() => setUsarCercania(true))}
                                        className="text-xs font-semibold text-(--color-primary) border border-[#D7DBFF] px-3 py-1.5 rounded-lg hover:bg-[#EEF0FF] transition"
                                    >
                                        {t('gasStations.useLocation')}
                                    </button>
                                    <span className="text-xs text-gray-500">
                                        {locStatus === "ready" ? t('gasStations.locationReady') : t('gasStations.locationMissing')}
                                    </span>
                                </div>
                            </div>

                            {/* PROVINCIA + MUNICIPIO */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="relative">
                                    <label htmlFor="provincia" className="block text-sm font-medium text-gray-700 mb-2">
                                        {t('filter.province')}
                                    </label>
                                    <input
                                        id="provincia"
                                        type="text"
                                        placeholder={t('gasStations.provincePlaceholder')}
                                        value={provincia}
                                        onChange={(e) => { updateParams({ provincia: e.target.value.trim() || null }); setShowProvinciaDropdown(true); }}
                                        onFocus={() => setShowProvinciaDropdown(true)}
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-full border border-[#C8CAEE] focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary)/20 rounded-xl px-4 py-2.5 outline-none transition"
                                        autoComplete="off"
                                    />
                                    {showProvinciaDropdown && provincia && (
                                        <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                                            {provinciasUnicas.filter(p => p.toLowerCase().includes(provincia.toLowerCase())).slice(0, 8).map(prov => (
                                                <button key={prov} type="button" onClick={() => { updateParams({ provincia: prov }); setShowProvinciaDropdown(false); }} className="w-full text-left px-4 py-2.5 hover:bg-[#F8F9FF] transition-colors text-sm">
                                                    {prov}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="relative">
                                    <label htmlFor="municipio" className="block text-sm font-medium text-gray-700 mb-2">
                                        {t('filter.municipality')}
                                    </label>
                                    <input
                                        id="municipio"
                                        type="text"
                                        placeholder={t('gasStations.municipalityPlaceholder')}
                                        value={municipio}
                                        onChange={(e) => { updateParams({ municipio: e.target.value.trim() || null }); setShowMunicipioDropdown(true); }}
                                        onFocus={() => setShowMunicipioDropdown(true)}
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-full border border-[#C8CAEE] focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary)/20 rounded-xl px-4 py-2.5 outline-none transition"
                                        autoComplete="off"
                                    />
                                    {showMunicipioDropdown && municipio && (
                                        <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                                            {municipiosUnicas.filter(m => m.toLowerCase().includes(municipio.toLowerCase())).slice(0, 8).map(muni => (
                                                <button key={muni} type="button" onClick={() => { updateParams({ municipio: muni }); setShowMunicipioDropdown(false); }} className="w-full text-left px-4 py-2.5 hover:bg-[#F8F9FF] transition-colors text-sm">
                                                    {muni}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* NOMBRE + PRECIO MÁX */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="nombre" className="block text-sm font-medium text-gray-700 mb-2">
                                        {t('filter.brandName')}
                                    </label>
                                    <input
                                        id="nombre"
                                        type="text"
                                        placeholder={t('gasStations.brandPlaceholder')}
                                        value={nombre}
                                        onChange={(e) => setNombre(e.target.value)}
                                        className="w-full border border-[#C8CAEE] focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary)/20 rounded-xl px-4 py-2.5 outline-none transition"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="precioMax" className="block text-sm font-medium text-gray-700 mb-2">
                                        {t('gasStations.maxPrice')}
                                    </label>
                                    <input
                                        id="precioMax"
                                        type="number"
                                        step="0.01"
                                        placeholder={t('gasStations.maxPricePlaceholder')}
                                        value={precioMax}
                                        onChange={(e) => setPrecioMax(e.target.value)}
                                        className="w-full border border-[#C8CAEE] focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary)/20 rounded-xl px-4 py-2.5 outline-none transition"
                                    />
                                </div>
                            </div>

                            {/* MARCAS */}
                            <div>
                                <p className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                    </svg>
                                    {t('gasStations.filterByBrand')}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {MARCAS_POPULARES.map((marca) => {
                                        const selected = brands.includes(marca.nombre);
                                        return (
                                            <button
                                                key={marca.nombre}
                                                type="button"
                                                onClick={() => toggleMarca(marca.nombre)}
                                                aria-pressed={selected}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-[background-color,border-color,color,box-shadow] duration-150 ease-(--tg-ease) ${
                                                    selected
                                                        ? 'bg-(--color-primary) text-white shadow-sm'
                                                        : 'bg-white border border-gray-300 text-gray-700 hover:border-(--color-primary) hover:text-(--color-primary)'
                                                }`}
                                            >
                                                <span
                                                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                                                    style={{ background: selected ? 'rgba(255,255,255,0.6)' : marca.color }}
                                                />
                                                {marca.nombre}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* SOLO CON PRECIO */}
                            <label className="flex items-center gap-3 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={soloConPrecio}
                                    onChange={(e) => setSoloConPrecio(e.target.checked)}
                                    className="w-4 h-4 text-(--color-primary) rounded border-gray-300 focus:ring-(--color-primary)"
                                />
                                <span className="text-sm text-gray-700">{t('gasStations.onlyWithPrice')}</span>
                            </label>
                        </div>

                        {/* Footer – CTA */}
                        <div className="px-5 py-4 border-t border-gray-100 shrink-0">
                            <button
                                type="button"
                                onClick={() => setFiltrosAbiertos(false)}
                                className="w-full py-3 bg-(--color-primary) text-white rounded-xl font-semibold text-sm hover:bg-[#001A8A] transition"
                            >
                                {t('gasStations.showResults', { count: filtered.length })}
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
