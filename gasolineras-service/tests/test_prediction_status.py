"""El estado de la predicción dice cuándo corrió el job y si lleva demasiado sin hacerlo."""
from datetime import date, datetime, timezone

from app.routes.prediction import build_prediction_status

TODAY = date(2026, 12, 15)


def _row(run_date):
    return {"run_date": run_date, "rows": 800, "stations": 120, "updated_at": datetime(2026, 12, 14, 5, tzinfo=timezone.utc)}


def test_ejecucion_de_ayer_esta_al_dia():
    status = build_prediction_status(_row(date(2026, 12, 14)), TODAY)
    assert status["is_stale"] is False
    assert status["age_days"] == 1
    assert status["stations"] == 120


def test_mas_de_dos_dias_sin_ejecutar_esta_caducada():
    assert build_prediction_status(_row(date(2026, 12, 12)), TODAY)["is_stale"] is True


def test_sin_filas_esta_caducada_y_sin_fecha():
    status = build_prediction_status(None, TODAY)
    assert status["is_stale"] is True
    assert status["run_date"] is None
    assert status["rows"] == 0
