import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FaHeart, FaMapMarkerAlt, FaRoute } from 'react-icons/fa';
import { useFavorites } from '../hooks/useFavorites';
import { useAuth } from '../contexts/AuthContext';
import { useLocationContext } from '../contexts/LocationContext';
import StationList from '../components/StationList';
import type { StationListItem } from '../components/StationListCard';
import { getBrandByRotulo } from '../data/brands';
import { useBrandPreferences } from '../hooks/useBrandPreferences';
import { computeTiers, distanceKm, parsePrice, tierOf } from '../lib/stations';
import { Suspense } from 'react';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import ChunkErrorBoundary from '../components/ChunkErrorBoundary';
import { fetchGasolinerasLote, type CambioAyer, type GasolineraLote } from '../api/favorites';

const PrediccionRepostaje = lazyWithRetry(() => import('../components/PrediccionRepostaje'));

// Campo de precio de la gasolinera -> clave de cambio_ayer del lote
const CAMBIO_POR_COMBUSTIBLE: Record<string, keyof CambioAyer> = {
  'Precio Gasolina 95 E5': 'g95',
  'Precio Gasolina 98 E5': 'g98',
  'Precio Gasoleo A': 'diesel',
  'Precio Gasoleo Premium': 'dieselPlus',
};

export default function Favoritos() {
  const { t } = useTranslation();
  const { isAuthenticated, user } = useAuth();
  const { favoritos, loading: favLoading } = useFavorites();
  const { location } = useLocationContext();
  const [gasolineras, setGasolineras] = useState<GasolineraLote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inflightRef = useRef<Promise<void> | null>(null);
  const lastKeyRef = useRef<string>('');
  const lastFetchRef = useRef<{ key: string; at: number } | null>(null);
  const combustibleSeleccionado = user?.combustible_favorito || "Precio Gasolina 95 E5";
  const { esMarcaFavorita, getSocio } = useBrandPreferences();
  const navigate = useNavigate();

  const cargarGasolinerasFavoritas = useCallback(async (ids: string[]) => {
    const uniqueIds = [...new Set(ids)];
    const key = [...uniqueIds].sort((a, b) => a.localeCompare(b)).join('|');
    const lastFetch = lastFetchRef.current;
    if (lastFetch?.key === key && Date.now() - lastFetch.at < 30_000) {
      return;
    }
    if (inflightRef.current && lastKeyRef.current === key) {
      return;
    }

    lastKeyRef.current = key;
    lastFetchRef.current = { key, at: Date.now() };
    setLoading(true);
    setError(null);

    const request = fetchGasolinerasLote(uniqueIds).then(setGasolineras);

    inflightRef.current = request;

    try {
      await request;
    } catch (err: any) {
      setError(err.message || 'Error al cargar gasolineras favoritas');
      console.error('Error:', err);
    } finally {
      if (inflightRef.current === request) {
        inflightRef.current = null;
      }
      setLoading(false);
    }
  }, []);

  // Sin sesión también: las favoritas viven en este dispositivo.
  useEffect(() => {
    if (favoritos.length === 0) {
      setGasolineras([]);
      if (!favLoading) setLoading(false);
      return;
    }
    void cargarGasolinerasFavoritas(favoritos);
  }, [favoritos, favLoading, cargarGasolinerasFavoritas]);

  // Tarjetas de la lista general (mismo nivel de precio). Distancia solo si la ubicación ya es conocida.
  const favoriteCards = useMemo<StationListItem[]>(() => {
    const prices = gasolineras.map((g) => parsePrice(g[combustibleSeleccionado])).filter((p): p is number => p !== null);
    const tiers = computeTiers(prices);
    const campoCambio = CAMBIO_POR_COMBUSTIBLE[combustibleSeleccionado];
    const cards: StationListItem[] = gasolineras.map((g) => {
      const name = g['Rótulo'] ?? '';
      const price = parsePrice(g[combustibleSeleccionado]);
      const brandId = getBrandByRotulo(name)?.id;
      const lat = Number(g.Latitud);
      const lon = Number(g.Longitud);
      return {
        id: String(g.IDEESS),
        name,
        place: [g.Municipio, g.Provincia].filter(Boolean).join(', '),
        price,
        tier: tierOf(price, tiers),
        distanceKm: location && Number.isFinite(lat) && Number.isFinite(lon)
          ? distanceKm(location.lat, location.lon, lat, lon)
          : null,
        cheapest: false,
        member: brandId && getSocio(brandId) ? 'partner' : brandId && esMarcaFavorita(brandId) ? 'favorite' : 'none',
        cambioAyer: campoCambio ? (g.cambio_ayer?.[campoCambio] ?? null) : null,
      };
    });
    let cheapest: StationListItem | null = null;
    for (const card of cards) {
      if (card.price !== null && (cheapest === null || card.price < (cheapest.price ?? Infinity))) cheapest = card;
    }
    if (cheapest) cheapest.cheapest = true;
    return cards;
  }, [gasolineras, combustibleSeleccionado, esMarcaFavorita, getSocio, location]);

  const mediaPrecio = (campo: string) => {
    const precios = gasolineras.map((g) => parsePrice(g[campo])).filter((p): p is number => p !== null);
    return precios.length ? precios.reduce((acc, p) => acc + p, 0) / precios.length : 0;
  };

  if (loading || favLoading) {
    return (
      <div className="min-h-screen bg-linear-to-br from-tg-b-e8eafe via-tg-b-f1f2ff to-tg-b-e3e6ff flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-(--color-primary) border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-fg-muted font-medium">{t('favorites.loadingFavorites')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-linear-to-br from-tg-b-e8eafe via-tg-b-f1f2ff to-tg-b-e3e6ff flex items-center justify-center px-4">
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 max-w-md">
          <p className="text-red-700 font-medium">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-linear-to-br from-tg-b-f5f6ff via-tg-b-eef0ff to-tg-b-e9ecff py-8">
      <div className="max-w-7xl mx-auto px-4">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col gap-4 rounded-2xl border border-tg-l-d9dbf2 bg-surface/80 p-5 shadow-sm md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-2xl bg-(--color-primary) text-white flex items-center justify-center shadow">
                <FaHeart className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-3xl font-semibold text-tg-t-0f172a">
                  {t('favorites.title')}
                </h1>
                <p className="text-sm text-fg-muted mt-1">
                  {gasolineras.length === 0
                    ? t('favorites.noFavorites')
                    : t('favorites.stationSaved', { count: gasolineras.length })
                  }
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate('/gasolineras')}
              className="w-full md:w-auto px-5 py-2.5 bg-(--color-primary) text-white rounded-xl hover:bg-[#001A8A] transition font-medium flex items-center justify-center gap-2 shadow"
            >
              <FaRoute />
              {t('favorites.exploreStations')}
            </button>
          </div>
        </div>

        {!isAuthenticated && (
          <p className="mb-6 rounded-xl border border-tg-l-d9dbf2 bg-surface/80 px-4 py-3 text-sm text-fg-muted">
            {t('favorites.guestNotice')}{' '}
            <Link to="/login" className="font-semibold text-(--color-primary) underline">
              {t('favorites.guestLogin')}
            </Link>
          </p>
        )}

        {/* Contenido */}
        {gasolineras.length === 0 ? (
          <div className="bg-surface rounded-3xl shadow-xl p-8 md:p-12">
            <div className="grid gap-8 md:grid-cols-[1.2fr_1fr] items-center">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-tg-b-eef0ff px-3 py-1 text-xs font-semibold text-(--color-primary)">
                  <FaHeart />
                  {t('favorites.noFavorites')}
                </div>
                <h2 className="text-2xl md:text-3xl font-semibold text-tg-t-0f172a mt-4 mb-3">
                  {t('favorites.noFavoritesDescription')}
                </h2>
                <p className="text-fg-muted max-w-md">
                  {t('favorites.searchStations')}
                </p>
                <button
                  onClick={() => navigate('/gasolineras')}
                  className="mt-6 px-6 py-3 bg-(--color-primary) text-white rounded-xl font-semibold hover:bg-[#001A8A] transition inline-flex items-center gap-2"
                >
                  <FaMapMarkerAlt />
                  {t('favorites.searchStations')}
                </button>
              </div>
              <div className="relative">
                <div className="absolute -top-6 -left-6 h-20 w-20 rounded-2xl bg-tg-b-eef0ff" />
                <div className="absolute -bottom-4 -right-4 h-16 w-16 rounded-2xl bg-tg-b-dce0ff" />
                <div className="relative rounded-3xl border border-tg-l-e6e9ff bg-linear-to-br from-tg-b-f7f8ff to-surface p-6 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-2xl bg-surface shadow flex items-center justify-center text-(--color-primary)">
                      <FaHeart className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm text-fg-muted">{t('favorites.totalFavorites')}</p>
                      <p className="text-2xl font-bold text-tg-t-0f172a">0</p>
                    </div>
                  </div>
                  <div className="mt-4 h-2 rounded-full bg-tg-b-eef0ff">
                    <div className="h-2 rounded-full bg-(--color-primary)" style={{ width: "18%" }} />
                  </div>
                  <p className="text-xs text-fg-muted mt-3">
                    {t('favorites.exploreStations')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Estadísticas rápidas: tira compacta, sin duplicar el panel de la tabla */}
            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="bg-surface rounded-xl border border-tg-l-e7e9fb px-3 py-3 sm:px-4 sm:py-4 shadow-sm flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
                <div className="bg-blue-100 p-2 rounded-lg shrink-0">
                  <svg className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs text-fg-muted font-semibold uppercase tracking-wide truncate">{t('favorites.averagePrice95')}</p>
                  <p className="text-base sm:text-xl font-bold text-(--color-primary)">
                    {mediaPrecio('Precio Gasolina 95 E5').toFixed(3)}€
                  </p>
                </div>
              </div>

              <div className="bg-surface rounded-xl border border-tg-l-e7e9fb px-3 py-3 sm:px-4 sm:py-4 shadow-sm flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
                <div className="bg-green-100 p-2 rounded-lg shrink-0">
                  <svg className="w-4 h-4 sm:w-5 sm:h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs text-fg-muted font-semibold uppercase tracking-wide truncate">{t('favorites.averagePriceDiesel')}</p>
                  <p className="text-base sm:text-xl font-bold text-(--color-primary)">
                    {mediaPrecio('Precio Gasoleo A').toFixed(3)}€
                  </p>
                </div>
              </div>

              <div className="bg-surface rounded-xl border border-tg-l-e7e9fb px-3 py-3 sm:px-4 sm:py-4 shadow-sm flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
                <div className="bg-red-100 p-2 rounded-lg shrink-0">
                  <FaHeart className="w-4 h-4 sm:w-5 sm:h-5 text-red-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs text-fg-muted font-semibold uppercase tracking-wide truncate">{t('favorites.totalFavorites')}</p>
                  <p className="text-base sm:text-xl font-bold text-(--color-primary)">
                    {gasolineras.length}
                  </p>
                </div>
              </div>
            </div>

            {/* Predicción de precios próximos 7 días: primero, porque es el valor añadido frente a una lista simple */}
            <ChunkErrorBoundary>
              <Suspense fallback={<div className="bg-surface rounded-xl shadow-lg p-6 min-h-80" aria-busy="true" />}>
                <PrediccionRepostaje gasolineras={gasolineras} />
              </Suspense>
            </ChunkErrorBoundary>

            {/* Lista de gasolineras favoritas: misma tarjeta y paginación que la lista general */}
            <div className="mt-6">
              <StationList cards={favoriteCards} fuelField={combustibleSeleccionado} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
