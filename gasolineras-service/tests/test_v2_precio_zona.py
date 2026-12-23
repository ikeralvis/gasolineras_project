"""Tests v2: combustible en markers, orden por precio en /cerca, /comparacion y /lote.

Sin servicios externos: la capa memoria se prueba con un MemoryStore real y la capa
SQL con cursores mockeados (mismo patrón que test_gasolineras.py).
"""
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.models.viewport import MarkersViewport
from app.repositories.gasolineras_repository import GasolinerasRepository
from app.repositories.history_repository import HistoryRepository
from app.services.constants import SPAIN_TZ
from app.services.gasolinera_service import GasolineraService
from app.services.memory_store import MemoryStore

client = TestClient(app)


def _row(ideess, lat, lon, g95=None, diesel=None, g98=None, dp=None):
    return {
        "ideess": ideess, "rotulo": "R", "municipio": "M", "provincia": "P", "direccion": "D",
        "precio_95_e5": g95, "precio_95_e5_premium": None, "precio_98_e5": g98,
        "precio_gasoleo_a": diesel, "precio_gasoleo_b": None, "precio_gasoleo_premium": dp,
        "precio_diesel_renovable": None, "latitud": lat, "longitud": lon,
        "horario": None, "horario_parsed": None, "actualizado_en": None,
    }


def _service(rows, history=None):
    store = MemoryStore()
    store.snapshot_rows = rows
    store.history = history or {}
    sync = MagicMock()
    sync.memory_mode = True
    return GasolineraService(
        sync_service=sync,
        gas_repo=MagicMock(),
        history_repo=MagicMock(),
        memory_store=store,
        history_retention_days=30,
    )


def _yesterday():
    return datetime.now(SPAIN_TZ).date() - timedelta(days=1)


# ---------- 1. markers con combustible ----------

class TestMarkersFuel:
    def test_cluster_usa_el_minimo_del_combustible_elegido(self):
        svc = _service([
            _row("101", 40.0, -3.0, g95=1.5, diesel=1.2),
            _row("102", 40.0001, -3.0001, g95=1.4, diesel=1.3),
        ])
        vp = MarkersViewport(lat_ne=40.5, lon_ne=-2.5, lat_sw=39.5, lon_sw=-3.5, zoom=10, fuel="diesel")

        data = svc.get_markers(vp)

        assert data["mode"] == "cluster"
        cluster = data["markers"][0]
        assert cluster["min_precio"] == "1,200"
        assert cluster["min_precio_95_e5"] == "1,200"  # misma clave, valor del combustible elegido

    def test_cluster_sin_fuel_sigue_siendo_gasolina_95(self):
        svc = _service([_row("101", 40.0, -3.0, g95=1.5, diesel=1.2)])
        vp = MarkersViewport(lat_ne=40.5, lon_ne=-2.5, lat_sw=39.5, lon_sw=-3.5, zoom=10)

        cluster = svc.get_markers(vp)["markers"][0]

        assert cluster["min_precio_95_e5"] == "1,500"
        assert cluster["min_precio"] == "1,500"

    def test_estaciones_ordenadas_por_el_combustible(self):
        svc = _service([
            _row("101", 40.0, -3.0, g95=1.1, diesel=1.5),
            _row("102", 40.0, -3.01, g95=1.9, diesel=1.2),
            _row("103", 40.0, -3.02, g95=1.0, diesel=None),
        ])
        vp = MarkersViewport(lat_ne=40.5, lon_ne=-2.5, lat_sw=39.5, lon_sw=-3.5, zoom=14, fuel="diesel")

        ids = [m["station"]["IDEESS"] for m in svc.get_markers(vp)["markers"]]

        assert ids == ["102", "101", "103"]  # por diésel; sin precio al final

    def test_combustible_fuera_de_whitelist_es_422(self):
        with pytest.raises(ValueError):
            MarkersViewport(lat_ne=40.5, lon_ne=-2.5, lat_sw=39.5, lon_sw=-3.5, zoom=10, fuel="gpl")


# ---------- 2. /cerca orden=precio ----------

class TestCercaOrdenPrecio:
    ORIGIN = (40.0, -3.0)

    def _svc(self):
        return _service([
            _row("near", 40.01, -3.0, dp=1.9),
            _row("mid", 40.02, -3.0, dp=1.5),
            _row("tie_far", 40.025, -3.0, dp=1.5),
            _row("cheap_far", 40.03, -3.0, dp=1.2),
            _row("no_price", 40.005, -3.0, dp=None),
        ])

    def test_orden_precio_ordena_antes_de_limitar(self):
        out = self._svc().nearby(*self.ORIGIN, 10, 2, orden="precio", fuel="dieselPlus")

        assert [g["IDEESS"] for g in out["gasolineras"]] == ["cheap_far", "mid"]

    def test_orden_precio_excluye_sin_precio_y_desempata_por_distancia(self):
        out = self._svc().nearby(*self.ORIGIN, 10, 10, orden="precio", fuel="dieselPlus")

        ids = [g["IDEESS"] for g in out["gasolineras"]]
        assert "no_price" not in ids
        assert ids == ["cheap_far", "mid", "tie_far", "near"]

    def test_orden_distancia_por_defecto_no_cambia(self):
        out = self._svc().nearby(*self.ORIGIN, 10, 2)

        assert [g["IDEESS"] for g in out["gasolineras"]] == ["no_price", "near"]

    def test_orden_invalido_es_422(self):
        with pytest.raises(HTTPException) as exc:
            self._svc().nearby(*self.ORIGIN, 10, 2, orden="rapido")
        assert exc.value.status_code == 422

    def test_sql_precio_filtra_nulos_y_ordena_antes_del_limit(self):
        cur = MagicMock()
        cur.__enter__ = MagicMock(return_value=cur)
        cur.__exit__ = MagicMock(return_value=False)
        cur.fetchall.return_value = []

        @contextmanager
        def fake_conn():
            yield MagicMock()

        with patch("app.repositories.gasolineras_repository.get_db_conn", fake_conn), \
             patch("app.repositories.gasolineras_repository.get_cursor", lambda conn: cur):
            GasolinerasRepository().nearby_rows(40.0, -3.0, 10, 5, orden="precio", price_col="precio_gasoleo_premium")

        sql = cur.execute.call_args[0][0]
        assert "AND precio_gasoleo_premium IS NOT NULL" in sql
        assert sql.index("ORDER BY precio_gasoleo_premium ASC") < sql.index("LIMIT")

    def test_columna_fuera_de_whitelist_no_llega_a_sql(self):
        with pytest.raises(HTTPException) as exc:
            GasolineraService._price_column("g95; DROP TABLE gasolineras")
        assert exc.value.status_code == 422


# ---------- 3. /{id}/comparacion ----------

class TestComparacion:
    def _zone_svc(self, origin_price=1.5):
        # Origen + 5 vecinos dentro de 5 km; uno lejano (111 km) que no cuenta.
        return _service([
            _row("O", 40.0, -3.0, diesel=origin_price),
            _row("a", 40.01, -3.0, diesel=1.4),
            _row("b", 40.02, -3.0, diesel=1.5),
            _row("c", 40.03, -3.0, diesel=1.6),
            _row("d", 40.04, -3.0, diesel=1.7),
            _row("e", 40.02, -3.0, diesel=1.3),
            _row("lejana", 41.0, -3.0, diesel=0.5),
        ])

    def test_zona_con_puesto_mediana_y_diferencia(self):
        out = self._zone_svc().comparacion("O", "diesel", 5)

        assert out == {
            "fuel": "diesel",
            "radio_km": 5,
            "muestra": 6,
            "precio": 1.5,
            "puesto": 3,          # 1 + dos precios menores (1.4 y 1.3)
            "mediana": 1.5,
            "minimo": 1.3,
            "diferencia_mediana": 0.0,
        }

    def test_empate_comparte_puesto(self):
        svc = self._zone_svc(origin_price=1.3)  # 'e' también vale 1.3

        out = svc.comparacion("O", "diesel", 5)

        assert out["puesto"] == 1

    def test_muestra_menor_de_5_deja_nulos(self):
        svc = _service([_row("O", 40.0, -3.0, diesel=1.5), _row("a", 40.01, -3.0, diesel=1.4)])

        out = svc.comparacion("O", "diesel", 5)

        assert out["muestra"] == 2
        assert out["puesto"] is None
        assert out["mediana"] is None
        assert out["diferencia_mediana"] is None

    def test_sin_precio_en_la_estacion_deja_nulos(self):
        svc = self._zone_svc()
        svc.memory_store.snapshot_rows[0]["precio_gasoleo_a"] = None

        out = svc.comparacion("O", "diesel", 5)

        assert out["precio"] is None
        assert out["puesto"] is None
        assert out["mediana"] is None
        assert out["muestra"] == 5

    def test_estacion_inexistente_es_404(self):
        with pytest.raises(HTTPException) as exc:
            self._zone_svc().comparacion("nope", "diesel", 5)
        assert exc.value.status_code == 404

    def test_radio_fuera_de_rango_es_422(self):
        with pytest.raises(HTTPException) as exc:
            self._zone_svc().comparacion("O", "diesel", 60)
        assert exc.value.status_code == 422

    def test_ruta_valida_parametros(self):
        svc = self._zone_svc()
        with patch("app.routes.gasolineras._gas_service", svc):
            assert client.get("/gasolineras/O/comparacion?radio_km=60").status_code == 422
            assert client.get("/gasolineras/O/comparacion?fuel=gpl").status_code == 422
            ok = client.get("/gasolineras/O/comparacion?fuel=diesel&radio_km=5")
        assert ok.status_code == 200
        assert ok.json()["muestra"] == 6

    def test_sql_zona_usa_radio_y_precio_no_nulo(self):
        origin = _row("O", 40.0, -3.0, diesel=1.5)
        cur = MagicMock()
        cur.__enter__ = MagicMock(return_value=cur)
        cur.__exit__ = MagicMock(return_value=False)
        cur.fetchone.return_value = origin
        cur.fetchall.return_value = [{"precio": 1.5}, {"precio": 1.4}]

        @contextmanager
        def fake_conn():
            yield MagicMock()

        sync = MagicMock()
        sync.memory_mode = False
        svc = GasolineraService(sync, GasolinerasRepository(), HistoryRepository(), MemoryStore(), 30)
        with patch("app.repositories.gasolineras_repository.get_db_conn", fake_conn), \
             patch("app.repositories.gasolineras_repository.get_cursor", lambda conn: cur):
            out = svc.comparacion("O", "diesel", 5)

        assert out["muestra"] == 2
        zone_sql, zone_params = cur.execute.call_args_list[-1][0]
        assert "g.precio_gasoleo_a IS NOT NULL" in zone_sql
        assert "ST_DWithin(g.geom, ref.geom, %s)" in zone_sql
        assert zone_params == ["O", 5000]


# ---------- 4. /lote ----------

class TestLote:
    def _svc(self):
        yesterday = _yesterday()
        history = {
            "101": [
                {"ideess": "101", "fecha": date.today(), "p95": 9.9, "p98": None, "pa": 9.9, "pp": 9.9, "pdr": None},
                {"ideess": "101", "fecha": yesterday, "p95": 1.4, "p98": None, "pa": 1.3, "pp": 2.0, "pdr": None},
            ]
        }
        return _service([_row("101", 40.0, -3.0, g95=1.5, diesel=1.2, dp=1.9)], history=history)

    def test_cambio_ayer_por_combustible(self):
        out = self._svc().lote("101")

        g = out["gasolineras"][0]
        assert g["IDEESS"] == "101"
        assert g["cambio_ayer"] == {"g95": 0.1, "g98": None, "diesel": -0.1, "dieselPlus": -0.1}

    def test_ids_desconocidos_se_omiten_y_respetan_el_orden(self):
        svc = self._svc()
        svc.memory_store.snapshot_rows.append(_row("102", 40.1, -3.0, g95=1.6))

        out = svc.lote("999,102,101")

        assert [g["IDEESS"] for g in out["gasolineras"]] == ["102", "101"]

    @pytest.mark.parametrize("ids", ["", "a,1", "1,,2", ",".join(str(i) for i in range(1, 52))])
    def test_ids_invalidos_son_422(self, ids):
        with pytest.raises(HTTPException) as exc:
            self._svc().lote(ids)
        assert exc.value.status_code == 422

    def test_postgres_dos_consultas_en_total(self):
        yesterday = _yesterday()
        cur = MagicMock()
        cur.__enter__ = MagicMock(return_value=cur)
        cur.__exit__ = MagicMock(return_value=False)
        cur.fetchall.side_effect = [
            [_row("101", 40.0, -3.0, g95=1.5, diesel=1.2, dp=1.9), _row("102", 40.1, -3.0, g95=1.6)],
            [{"ideess": "101", "fecha": yesterday, "p95": 1.4, "p98": None, "pa": 1.3, "pp": None}],
        ]

        @contextmanager
        def fake_conn():
            yield MagicMock()

        sync = MagicMock()
        sync.memory_mode = False
        svc = GasolineraService(sync, GasolinerasRepository(), HistoryRepository(), MemoryStore(), 30)
        with patch("app.repositories.gasolineras_repository.get_db_conn", fake_conn), \
             patch("app.repositories.gasolineras_repository.get_cursor", lambda conn: cur), \
             patch("app.repositories.history_repository.get_db_conn", fake_conn), \
             patch("app.repositories.history_repository.get_cursor", lambda conn: cur):
            out = svc.lote("101,102,103")

        assert cur.execute.call_count == 2
        assert [g["IDEESS"] for g in out["gasolineras"]] == ["101", "102"]
        assert out["gasolineras"][0]["cambio_ayer"]["g95"] == 0.1
        assert out["gasolineras"][1]["cambio_ayer"]["g95"] is None

    def test_ruta_lote_no_cae_en_id(self):
        with patch("app.routes.gasolineras._gas_service", self._svc()):
            ok = client.get("/gasolineras/lote?ids=101")
            bad = client.get("/gasolineras/lote?ids=x")

        assert ok.status_code == 200
        assert ok.json()["gasolineras"][0]["IDEESS"] == "101"
        assert bad.status_code == 422


# ---------- 5. rutas: /cerca y /markers ----------

class TestRutasV2:
    def test_cerca_acepta_orden_y_fuel(self):
        svc = _service([_row("101", 40.01, -3.0, dp=1.9), _row("102", 40.02, -3.0, dp=1.1)])
        with patch("app.routes.gasolineras._gas_service", svc):
            resp = client.get("/gasolineras/cerca?lat=40&lon=-3&km=10&limit=1&orden=precio&fuel=dieselPlus")

        assert resp.status_code == 200
        assert [g["IDEESS"] for g in resp.json()["gasolineras"]] == ["102"]

    def test_cerca_orden_invalido_es_422(self):
        assert client.get("/gasolineras/cerca?lat=40&lon=-3&orden=rapido").status_code == 422

    def test_markers_sin_fuel_sigue_funcionando(self):
        svc = _service([_row("101", 40.0, -3.0, g95=1.5)])
        body = {"lat_ne": 40.5, "lon_ne": -2.5, "lat_sw": 39.5, "lon_sw": -3.5, "zoom": 10}
        with patch("app.routes.gasolineras._gas_service", svc):
            resp = client.post("/gasolineras/markers", json=body)

        assert resp.status_code == 200
        assert resp.json()["markers"][0]["min_precio_95_e5"] == "1,500"

    def test_markers_fuel_invalido_es_422(self):
        body = {"lat_ne": 40.5, "lon_ne": -2.5, "lat_sw": 39.5, "lon_sw": -3.5, "zoom": 10, "fuel": "gpl"}
        assert client.post("/gasolineras/markers", json=body).status_code == 422
