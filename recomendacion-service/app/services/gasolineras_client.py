"""
Cliente para obtener datos de gasolineras.

Consume el endpoint GET /gasolineras del gateway, que ya expone los datos
normalizados del gasolineras-service.

Formato esperado de la respuesta:
  { "gasolineras": [ {...}, ... ], "total": N }
o una lista directa [ {...}, ... ]
"""
import asyncio
import base64
import json
import logging
import time
from typing import List, Optional
from urllib.parse import urlparse

import httpx

from app.config import settings
from app.models.schemas import GasolineraInternal, COMBUSTIBLE_FIELD_MAP

logger = logging.getLogger(__name__)

_GCP_METADATA_TOKEN_URL = (
    "http://metadata.google.internal/computeMetadata/v1/instance/"
    "service-accounts/default/identity?audience={audience}"
)
# Los precios se publican a las 06:00 y 14:00; 10 min evita recargar en cada petición.
STATIONS_CACHE_TTL_S = 600.0
# Renovar el identity token este margen antes de que caduque.
TOKEN_REFRESH_MARGIN_S = 300.0

_http_client: Optional[httpx.AsyncClient] = None
_token_cache: dict[str, tuple[str, float]] = {}  # audience -> (token, válido hasta epoch)
_stations_cache: Optional[tuple[float, tuple[dict, ...]]] = None  # (válido hasta monotonic, filas crudas)
_stations_lock = asyncio.Lock()


def _get_http_client() -> httpx.AsyncClient:
    """Cliente HTTP compartido por el módulo; se cierra en el shutdown de la app."""
    global _http_client
    if _http_client is None:
        _http_client = httpx.AsyncClient()
    return _http_client


async def close_http_client() -> None:
    global _http_client
    if _http_client is not None:
        await _http_client.aclose()
        _http_client = None


def _token_valid_until(token: str) -> float:
    """Instante epoch hasta el que el token se puede reutilizar (exp del JWT menos margen)."""
    try:
        payload = token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        return float(json.loads(base64.urlsafe_b64decode(payload))["exp"]) - TOKEN_REFRESH_MARGIN_S
    except Exception:
        # shortcut: token sin exp legible, reutilizar 30 min (los de GCP duran 1 h)
        return time.time() + 1800


async def _get_identity_token(audience: str) -> Optional[str]:
    """Obtiene un OIDC identity token del metadata server de GCP para autenticar llamadas Cloud Run→Cloud Run."""
    cached = _token_cache.get(audience)
    if cached and time.time() < cached[1]:
        return cached[0]
    try:
        url = _GCP_METADATA_TOKEN_URL.format(audience=audience)
        resp = await _get_http_client().get(url, headers={"Metadata-Flavor": "Google"}, timeout=5)
        resp.raise_for_status()
        token = resp.text.strip()
    except Exception as exc:
        logger.debug("No se pudo obtener identity token GCP: %s", exc)
        return None
    _token_cache[audience] = (token, _token_valid_until(token))
    return token


def _parse_precio(raw: Optional[str]) -> Optional[float]:
    """Convierte cadenas de precio como '1.459' o '1,459' a float."""
    if not raw or not str(raw).strip():
        return None
    try:
        return float(str(raw).replace(",", ".").strip())
    except ValueError:
        return None


def _raw_to_internal(
    raw: dict, combustible: str
) -> Optional[GasolineraInternal]:
    """Convierte un dict del endpoint GET /api/gasolineras del gateway al modelo interno."""
    # Coordenadas (el campo puede venir como float o como string con coma decimal)
    def _coord(val) -> Optional[float]:
        if val is None:
            return None
        try:
            return float(str(val).replace(",", "."))
        except ValueError:
            return None

    lat = _coord(raw.get("Latitud") or raw.get("latitud"))
    lon = _coord(
        raw.get("Longitud (WGS84)")
        or raw.get("Longitud")
        or raw.get("longitud")
    )

    if lat is None or lon is None or lat == 0 or lon == 0:
        return None

    # Precio del combustible solicitado
    campo_precio = COMBUSTIBLE_FIELD_MAP.get(combustible, "Precio Gasolina 95 E5")
    precio_raw = raw.get(campo_precio)
    precio = _parse_precio(precio_raw)

    osm_highway = (
        raw.get("osm_highway")
        or raw.get("highway")
        or raw.get("osm:highway")
        or ""
    )
    service_area_flag = bool(
        raw.get("es_area_servicio")
        or raw.get("is_service_area")
        or raw.get("in_service_area")
    )

    normalized_name = str(raw.get("Rótulo") or raw.get("rotulo") or raw.get("nombre") or "").lower()
    normalized_address = str(raw.get("Dirección") or raw.get("direccion") or "").lower()
    inferred_service_area = "area de servicio" in normalized_name or "area de servicio" in normalized_address

    return GasolineraInternal(
        id=str(raw.get("IDEESS") or raw.get("ideess") or ""),
        nombre=str(raw.get("Rótulo") or raw.get("rotulo") or raw.get("nombre") or ""),
        direccion=str(
            raw.get("Dirección") or raw.get("direccion") or raw.get("Dirección") or ""
        ),
        municipio=str(raw.get("Municipio") or raw.get("municipio") or ""),
        provincia=str(raw.get("Provincia") or raw.get("provincia") or ""),
        lat=lat,
        lon=lon,
        precio=precio,
        horario=str(raw.get("Horario") or raw.get("horario") or ""),
        tipo_venta=str(raw.get("Tipo Venta") or raw.get("tipo_venta") or ""),
        osm_highway=str(osm_highway or "").strip() or None,
        es_area_servicio=service_area_flag or inferred_service_area,
    )


async def _download_raw_stations() -> list:
    """Descarga las filas crudas del gateway (o del Ministerio si el gateway falla)."""
    client = _get_http_client()
    url = settings.GASOLINERAS_API_URL
    if "limit=" not in url:
        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}limit=20000"

    logger.debug("Obteniendo gasolineras desde %s", url)
    try:
        headers = {}
        parsed = urlparse(url)
        if parsed.hostname and parsed.hostname.endswith(".run.app"):
            audience = f"{parsed.scheme}://{parsed.netloc}"
            token = await _get_identity_token(audience)
            if token:
                headers["Authorization"] = f"Bearer {token}"
                logger.debug("Identity token GCP añadido para %s", audience)

        resp = await client.get(url, timeout=settings.GASOLINERAS_TIMEOUT_S, headers=headers)
        resp.raise_for_status()
        data = resp.json()
        source = "gateway"
    except Exception as exc:
        logger.warning("Fuente gateway no disponible (%s). Usando fallback Ministerio...", exc)
        resp = await client.get(settings.GOBIERNO_API_URL, timeout=settings.GASOLINERAS_TIMEOUT_S)
        resp.raise_for_status()
        data = resp.json()
        source = "ministerio"

    if isinstance(data, list):
        raw_list = data
    elif isinstance(data, dict):
        raw_list = (
            data.get("gasolineras")
            or data.get("ListaEESSPrecio")
            or data.get("data")
            or data.get("results")
            or []
        )
    else:
        raw_list = []

    logger.info("Gasolineras recibidas desde %s: %d", source, len(raw_list))
    return raw_list


def _stations_fresh() -> bool:
    return _stations_cache is not None and time.monotonic() < _stations_cache[0]


async def get_raw_stations() -> list:
    """
    Filas crudas de gasolineras, cacheadas STATIONS_CACHE_TTL_S.

    Las misses concurrentes comparten una sola descarga. Los errores y las listas
    vacías no se cachean. Devuelve una lista nueva: mutarla no altera la caché.
    """
    global _stations_cache
    if not _stations_fresh():
        async with _stations_lock:
            if not _stations_fresh():
                raw = await _download_raw_stations()
                if not raw:
                    return []
                _stations_cache = (time.monotonic() + STATIONS_CACHE_TTL_S, tuple(raw))
    return list(_stations_cache[1])


async def fetch_gasolineras(combustible: str) -> List[GasolineraInternal]:
    """
    Devuelve las gasolineras normalizadas al modelo interno para el combustible indicado.
    """
    result = []
    for raw in await get_raw_stations():
        station = _raw_to_internal(raw, combustible)
        if station is not None:
            result.append(station)

    logger.debug("Gasolineras válidas con coordenadas: %d", len(result))
    return result
