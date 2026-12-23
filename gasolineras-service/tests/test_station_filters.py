"""Filtros en servidor: se aplican antes de ordenar y recortar."""
from tests.test_v2_precio_zona import _row, _service

from app.services.station_filters import StationFilters


def _rows():
    a = _row("1", 40.0, -3.0, g95=1.40)
    b = _row("2", 40.01, -3.0, g95=1.60)
    c = _row("3", 43.2, -2.9, g95=1.30)  # lejos: solo aparece al pedir su provincia
    b["rotulo"], c["rotulo"], c["provincia"] = "REPSOL", "Easy Gas", "BIZKAIA"
    return [a, b, c]


def _ids(result):
    return [g["IDEESS"] for g in result["gasolineras"]]


def test_marca_y_precio_se_filtran_antes_de_recortar():
    svc = _service(_rows())
    assert _ids(svc.nearby(40.0, -3.0, 50, 1, orden="precio", marcas="repsol,bp")) == ["2"]
    assert _ids(svc.nearby(40.0, -3.0, 50, 10, precio_max=1.5)) == ["1"]


def test_provincia_ignora_el_radio():
    assert _ids(_service(_rows()).nearby(40.0, -3.0, 5, 10, provincia="bizkaia")) == ["3"]


def test_sql_parametriza_los_valores():
    sql, params = StationFilters(nombre="x'; drop", marcas=("bp",), precio_max=1.5).sql("precio_gasoleo_a")
    assert "drop" not in sql and "precio_gasoleo_a <= %s" in sql
    assert params == ["%x'; drop%", ["%bp%"], 1.5]
