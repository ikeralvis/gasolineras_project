import threading
from contextlib import contextmanager
from unittest.mock import patch

from app.config import Settings
from app.db import connection


def test_internal_secret_is_required_by_default(monkeypatch):
    monkeypatch.delenv("USE_INTERNAL_API_SECRET", raising=False)
    assert Settings.from_env().use_internal_api_secret


def test_db_requests_queue_instead_of_exhausting_the_pool():
    active, peak, lock = [], [], threading.Lock()

    @contextmanager
    def fake_conn():
        with lock:
            active.append(1)
            peak.append(len(active))
        threading.Event().wait(0.02)
        yield object()
        with lock:
            active.pop()

    def use():
        with connection.get_db_conn():
            pass

    with patch.object(connection, "_pooled_conn", fake_conn):
        threads = [threading.Thread(target=use) for _ in range(connection.POOL_MAX * 3)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
    assert max(peak) <= connection.POOL_MAX
