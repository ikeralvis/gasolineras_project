"""
Endpoints de lectura de predicciones de precios.
Los datos los escribe el Cloud Run Job prediction-service; aquí solo los leemos.
"""
import logging
from datetime import date, datetime
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Query, HTTPException
from app.db.connection import get_db_conn, get_cursor, is_db_configured

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/prediction", tags=["Predicción"])

MAX_STATIONS = 20
# El job corre cada día: más de 2 días sin una ejecución nueva es un fallo, no un retraso.
PREDICTION_STALE_DAYS = 2


def build_prediction_status(row: dict | None, today: date) -> dict:
    """Resume la última ejecución del job a partir de una fila agregada de prediction_forecasts."""
    run_date = row["run_date"] if row else None
    updated_at = row["updated_at"] if row else None
    age_days = (today - run_date).days if run_date else None
    return {
        "run_date": run_date.isoformat() if run_date else None,
        "updated_at": updated_at.isoformat() if updated_at else None,
        "age_days": age_days,
        "is_stale": age_days is None or age_days > PREDICTION_STALE_DAYS,
        "rows": row["rows"] if row else 0,
        "stations": row["stations"] if row else 0,
    }


@router.get("/batch")
def get_predictions_batch(
    ideess: str = Query(..., description="IDs separados por coma, máx 20"),
):
    """
    Devuelve las predicciones de precio para los próximos 7 días de las
    estaciones indicadas.  Agrupa los resultados por IDEESS.

    Respuesta:
    {
      "by_station": { "<ideess>": [ { fuel, forecast_date, run_date,
                                      precio_predicho, margen_min, margen_max } ] },
      "run_date": "YYYY-MM-DD"
    }
    """
    if not is_db_configured():
        raise HTTPException(status_code=503, detail="Base de datos no configurada")

    ids = [i.strip() for i in ideess.split(",") if i.strip()][:MAX_STATIONS]
    if not ids:
        raise HTTPException(status_code=400, detail="Parámetro 'ideess' requerido")

    try:
        with get_db_conn() as conn:
            with get_cursor(conn) as cur:
                cur.execute(
                    """
                    SELECT
                        ideess,
                        fuel,
                        forecast_date::text  AS forecast_date,
                        run_date::text       AS run_date,
                        precio_predicho::float,
                        margen_min::float,
                        margen_max::float,
                        -- vía jsonb: la columna aún no existe hasta que corra el job nuevo
                        COALESCE((to_jsonb(p)->>'fiable')::boolean, false) AS fiable
                    FROM prediction_forecasts p
                    WHERE ideess = ANY(%s)
                      AND forecast_date >= CURRENT_DATE
                      AND run_date = (SELECT max(run_date) FROM prediction_forecasts m WHERE m.ideess = p.ideess)
                    ORDER BY ideess, fuel, forecast_date
                    """,
                    (ids,),
                )
                rows = cur.fetchall()
    except Exception as exc:
        logger.error("Error consultando prediction_forecasts: %s", exc)
        raise HTTPException(status_code=500, detail="Error interno") from exc

    by_station: dict[str, list] = {}
    run_date: str | None = None

    for row in rows:
        d = dict(row)
        station_id = d["ideess"]
        if station_id not in by_station:
            by_station[station_id] = []
        by_station[station_id].append(d)
        if run_date is None:
            run_date = d.get("run_date")

    return {"by_station": by_station, "run_date": run_date}


@router.get("/status")
def prediction_status():
    """Fecha, tamaño y antigüedad de la última ejecución del job de predicción."""
    if not is_db_configured():
        raise HTTPException(status_code=503, detail="Base de datos no configurada")
    try:
        with get_db_conn() as conn:
            with get_cursor(conn) as cur:
                cur.execute(
                    """
                    SELECT run_date, count(*)::int AS rows, count(DISTINCT ideess)::int AS stations,
                           max(updated_at) AS updated_at
                    FROM prediction_forecasts
                    WHERE run_date = (SELECT max(run_date) FROM prediction_forecasts)
                    GROUP BY run_date
                    """
                )
                row = cur.fetchone()
    except Exception as exc:
        logger.error("Error consultando el estado de prediction_forecasts: %s", exc)
        raise HTTPException(status_code=500, detail="Error interno") from exc
    return build_prediction_status(dict(row) if row else None, datetime.now(ZoneInfo("Europe/Madrid")).date())


@router.get("/health")
def prediction_health():
    return {"status": "ok"}
