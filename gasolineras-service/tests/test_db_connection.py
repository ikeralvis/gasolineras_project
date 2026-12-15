"""El pool de PostgreSQL debe sobrevivir a conexiones cerradas por Neon y a un pool sustituido."""
from unittest.mock import MagicMock, patch

import pytest

from app.db import connection as db


class FakePool:
    def __init__(self, conns):
        self.conns = list(conns)
        self.closed = False
        self.returned = []

    def getconn(self):
        return self.conns.pop(0)

    def putconn(self, conn, close=False):
        self.returned.append((conn, close))

    def closeall(self):
        self.closed = True


def _conn(closed=False, ping_error=None):
    conn = MagicMock()
    conn.closed = closed
    cur = MagicMock()
    cur.__enter__.return_value = cur
    cur.__exit__.return_value = False
    if ping_error:
        cur.execute.side_effect = ping_error
    conn.cursor.return_value = cur
    return conn


@pytest.fixture(autouse=True)
def _reset(monkeypatch):
    monkeypatch.setattr(db, "_pool", None)
    monkeypatch.setattr(db, "is_db_configured", lambda: True)


def test_devuelve_la_conexion_al_pool_del_que_salio_aunque_se_haya_sustituido():
    """Regresión: devolver al pool nuevo lanzaba 'unkeyed connection' y activaba el modo memoria."""
    old_pool = FakePool([_conn()])
    new_pool = FakePool([])
    db._pool = old_pool

    with db.get_db_conn():
        db._pool = new_pool  # otro hilo recrea el pool mientras esta petición trabaja

    assert len(old_pool.returned) == 1
    assert new_pool.returned == []


def test_descarta_conexion_muerta_y_usa_otra_sin_recrear_el_pool():
    dead = _conn(ping_error=db.psycopg2.OperationalError("SSL connection has been closed unexpectedly"))
    good = _conn()
    pool = FakePool([dead, good])
    db._pool = pool

    with db.get_db_conn() as conn:
        assert conn is good

    assert (dead, True) in pool.returned
    assert pool.closed is False


def test_recrea_el_pool_si_siguen_fallando_las_conexiones():
    err = db.psycopg2.OperationalError("SSL connection has been closed unexpectedly")
    bad_pool = FakePool([_conn(ping_error=err) for _ in range(3)])
    fresh = FakePool([_conn()])
    db._pool = bad_pool

    with patch.object(db, "_build_pool", return_value=fresh):
        with db.get_db_conn():
            pass

    assert bad_pool.closed is True
    assert len(fresh.returned) == 1
