"""Caché de gasolineras, token de identidad y cliente HTTP compartido (sin red real)."""
import asyncio
import base64
import json
import time

import pytest

from app.services import gasolineras_client as gc


ROWS = [{"IDEESS": "1", "Latitud": "40.1", "Longitud (WGS84)": "-3.1", "Precio Gasolina 95 E5": "1,459"}]


@pytest.fixture(autouse=True)
def _reset_state(monkeypatch):
    monkeypatch.setattr(gc, "_stations_cache", None)
    monkeypatch.setattr(gc, "_stations_lock", asyncio.Lock())
    monkeypatch.setattr(gc, "_token_cache", {})


def _patch_download(monkeypatch, behaviour):
    """behaviour: lista de respuestas o excepciones, consumidas en orden. Cuenta descargas."""
    calls = {"n": 0}

    async def fake_download():
        calls["n"] += 1
        await asyncio.sleep(0.01)  # cede el control para que las misses concurrentes se solapen
        item = behaviour[min(calls["n"], len(behaviour)) - 1]
        if isinstance(item, Exception):
            raise item
        return item

    monkeypatch.setattr(gc, "_download_raw_stations", fake_download)
    return calls


def test_station_list_is_cached_within_ttl(monkeypatch):
    calls = _patch_download(monkeypatch, [ROWS])

    async def run():
        first = await gc.get_raw_stations()
        second = await gc.get_raw_stations()
        return first, second

    first, second = asyncio.run(run())
    assert calls["n"] == 1
    assert first == second == ROWS


def test_concurrent_misses_trigger_one_download(monkeypatch):
    calls = _patch_download(monkeypatch, [ROWS])

    async def run():
        return await asyncio.gather(*(gc.get_raw_stations() for _ in range(5)))

    results = asyncio.run(run())
    assert calls["n"] == 1
    assert all(r == ROWS for r in results)


def test_errors_are_not_cached(monkeypatch):
    calls = _patch_download(monkeypatch, [RuntimeError("gateway caído"), ROWS])

    async def run():
        with pytest.raises(RuntimeError):
            await gc.get_raw_stations()
        return await gc.get_raw_stations()

    assert asyncio.run(run()) == ROWS
    assert calls["n"] == 2


def test_empty_result_is_not_cached(monkeypatch):
    calls = _patch_download(monkeypatch, [[], ROWS])

    async def run():
        empty = await gc.get_raw_stations()
        full = await gc.get_raw_stations()
        return empty, full

    empty, full = asyncio.run(run())
    assert empty == []
    assert full == ROWS
    assert calls["n"] == 2


def test_caller_mutation_does_not_touch_cache(monkeypatch):
    _patch_download(monkeypatch, [list(ROWS)])

    async def run():
        first = await gc.get_raw_stations()
        first.clear()
        first.append({"IDEESS": "intruso"})
        return await gc.get_raw_stations()

    assert asyncio.run(run()) == ROWS


def test_expired_cache_triggers_new_download(monkeypatch):
    calls = _patch_download(monkeypatch, [ROWS, ROWS])

    async def run():
        await gc.get_raw_stations()
        # Simula que la entrada ya caducó (TTL de 10 min)
        gc._stations_cache = (time.monotonic() - 1, gc._stations_cache[1])
        await gc.get_raw_stations()

    asyncio.run(run())
    assert calls["n"] == 2


def test_shared_http_client_is_reused_and_closed():
    async def run():
        first = gc._get_http_client()
        second = gc._get_http_client()
        await gc.close_http_client()
        return first, second

    first, second = asyncio.run(run())
    assert first is second
    assert first.is_closed
    assert gc._http_client is None


def _jwt(exp: float) -> str:
    b64 = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
    return f"{b64({'alg': 'RS256'})}.{b64({'exp': exp})}.firma"


class _FakeResp:
    def __init__(self, text):
        self.text = text

    def raise_for_status(self):
        pass


class _FakeMetadataClient:
    def __init__(self, tokens):
        self.tokens = list(tokens)
        self.calls = 0

    async def get(self, url, **kwargs):
        self.calls += 1
        return _FakeResp(self.tokens.pop(0))


def test_identity_token_is_cached_until_near_expiry(monkeypatch):
    fake = _FakeMetadataClient([_jwt(time.time() + 3000), _jwt(time.time() + 3000)])
    monkeypatch.setattr(gc, "_get_http_client", lambda: fake)

    async def run():
        a = await gc._get_identity_token("https://svc.run.app")
        b = await gc._get_identity_token("https://svc.run.app")
        return a, b

    a, b = asyncio.run(run())
    assert a == b
    assert fake.calls == 1


def test_identity_token_refreshed_when_about_to_expire(monkeypatch):
    # exp dentro del margen de refresco: no debe reutilizarse
    fake = _FakeMetadataClient([_jwt(time.time() + 60), _jwt(time.time() + 3000)])
    monkeypatch.setattr(gc, "_get_http_client", lambda: fake)

    async def run():
        await gc._get_identity_token("https://svc.run.app")
        await gc._get_identity_token("https://svc.run.app")

    asyncio.run(run())
    assert fake.calls == 2
