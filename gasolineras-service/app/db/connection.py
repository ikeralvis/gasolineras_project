"""
Gestión de conexión a PostgreSQL (Neon / local)
"""
import os
import logging
import threading
from contextlib import contextmanager
from typing import Any

try:
    import psycopg2
    import psycopg2.pool
    from psycopg2.extras import RealDictCursor
    _HAS_PSYCOPG2 = True
except Exception:  # pragma: no cover - depende del entorno
    psycopg2 = None
    RealDictCursor = None
    _HAS_PSYCOPG2 = False

logger = logging.getLogger(__name__)

# -------------------------------------------------------------------
# Configuración
# Neon (y cualquier PostgreSQL cloud) requiere sslmode=require.
# En local con Docker puedes poner ?sslmode=disable en DATABASE_URL.
# -------------------------------------------------------------------
DATABASE_URL = os.environ.get("DATABASE_URL")


def is_db_configured() -> bool:
    """Indica si hay configuración para PostgreSQL en el entorno."""
    return _HAS_PSYCOPG2 and bool(DATABASE_URL)

_pool: Any | None = None
_pool_lock = threading.RLock()

# psycopg2 lanza PoolError en vez de esperar cuando el pool está lleno: aquí se hace cola.
POOL_MAX = 10
POOL_WAIT_SECONDS = 10
_slots = threading.BoundedSemaphore(POOL_MAX)


def _with_default_query_params(dsn: str, required: dict[str, str]) -> str:
    lower_dsn = dsn.lower()
    missing = [f"{key}=" for key in required.keys() if key not in lower_dsn]
    if not missing:
        return dsn

    connector = "&" if "?" in dsn else "?"
    suffix = "&".join(f"{key}={value}" for key, value in required.items() if f"{key}=" not in lower_dsn)
    return dsn + connector + suffix


def _build_pool():
    """Crea el pool de conexiones."""
    if not _HAS_PSYCOPG2:
        raise RuntimeError("psycopg2 no está disponible en este entorno")
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL env var is not set")

    dsn = DATABASE_URL
    # Añadimos sslmode=require y keepalives si no están ya especificados
    dsn = _with_default_query_params(
        dsn,
        {
            "sslmode": "require",
            "keepalives": "1",
            "keepalives_idle": "30",
            "keepalives_interval": "10",
            "keepalives_count": "5",
            "connect_timeout": "5",
        },
    )

    logger.info("🔌 Creando pool de conexiones PostgreSQL...")
    return psycopg2.pool.ThreadedConnectionPool(
        minconn=1,
        maxconn=POOL_MAX,
        dsn=dsn,
    )


def get_pool():
    """Obtiene (o crea) el pool de conexiones."""
    global _pool
    if not is_db_configured():
        raise RuntimeError("PostgreSQL no configurado (DATABASE_URL/psycopg2)")

    with _pool_lock:
        if _pool is None or _pool.closed:
            _pool = _build_pool()
        return _pool


def _reset_pool(bad_pool) -> None:
    """Descarta un pool solo si sigue siendo el activo (otro hilo pudo ya sustituirlo)."""
    global _pool
    with _pool_lock:
        if _pool is bad_pool:
            _pool = None
    try:
        bad_pool.closeall()
    except Exception:  # pragma: no cover - cierre best effort
        pass


def _ping_connection(conn) -> None:
    with conn.cursor() as cur:
        cur.execute("SELECT 1")


def _acquire_connection():
    """
    Devuelve (pool, conexión viva). La conexión debe devolverse al MISMO pool del que salió:
    si otro hilo sustituye el pool entre medias, psycopg2 rechaza la devolución
    ("trying to put unkeyed connection") y el servicio caía a modo memoria.

    Neon cierra conexiones inactivas: se descartan las muertas una a una, sin cerrar
    las que otras peticiones tienen en uso, y solo se recrea el pool si siguen fallando.
    """
    pool = get_pool()
    for _ in range(3):
        conn = pool.getconn()
        try:
            if conn.closed:
                raise psycopg2.OperationalError("conexión cerrada")
            _ping_connection(conn)
            return pool, conn
        except psycopg2.Error as exc:
            logger.warning("♻️ Conexión PostgreSQL muerta, se descarta: %s", exc)
            try:
                pool.putconn(conn, close=True)
            except Exception:  # pragma: no cover
                pass

    logger.warning("♻️ Reiniciando pool PostgreSQL tras varias conexiones muertas")
    _reset_pool(pool)
    pool = get_pool()
    conn = pool.getconn()
    _ping_connection(conn)
    return pool, conn


@contextmanager
def get_db_conn():
    """
    Context manager que entrega una conexión del pool.
    Hace commit automático al salir; rollback si hay excepción.
    Siempre devuelve la conexión al pool del que salió.
    """
    if not _slots.acquire(timeout=POOL_WAIT_SECONDS):
        raise RuntimeError("No hay conexiones libres en el pool de PostgreSQL")
    try:
        with _pooled_conn() as conn:
            yield conn
    finally:
        _slots.release()


@contextmanager
def _pooled_conn():
    pool, conn = _acquire_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        if not conn.closed:
            conn.rollback()
        raise
    finally:
        # Nunca devolvemos conexiones cerradas al pool para evitar reutilización rota.
        try:
            pool.putconn(conn, close=bool(conn.closed))
        except Exception as exc:
            logger.warning("No se pudo devolver la conexión al pool: %s", exc)
            try:
                conn.close()
            except Exception:  # pragma: no cover
                pass


def get_cursor(conn):
    """Devuelve un cursor que retorna filas como diccionarios."""
    if not _HAS_PSYCOPG2:
        raise RuntimeError("RealDictCursor no disponible (psycopg2 no instalado)")
    return conn.cursor(cursor_factory=RealDictCursor)


# -------------------------------------------------------------------
# Ciclo de vida (compatibilidad con main.py)
# -------------------------------------------------------------------

def test_db_connection() -> bool:
    """Prueba la conexión ejecutando una consulta trivial."""
    if not is_db_configured():
        raise RuntimeError("PostgreSQL no configurado")

    with get_db_conn() as conn:
        with get_cursor(conn) as cur:
            cur.execute("SELECT 1")
    logger.info("✅ Conexión a PostgreSQL verificada")
    return True


def close_db_connection():
    """Cierra todas las conexiones del pool."""
    global _pool
    if _pool and not _pool.closed:
        _pool.closeall()
        _pool = None
        logger.info("✅ Pool de conexiones PostgreSQL cerrado")
