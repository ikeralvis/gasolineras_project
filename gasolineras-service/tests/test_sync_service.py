from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.services import sync_service as module
from app.services.fetch_gobierno import _check_is_today
from app.services.memory_store import MemoryStore
from app.services.sync_service import SyncService

STATION = {"IDEESS": "1", "Latitud": 43.2, "Longitud": -2.9}


def make_service(gas_repo, history_repo=None):
    settings = SimpleNamespace(force_memory_mode=False, historical_scope="all", history_retention_days=30)
    gobierno = MagicMock()
    gobierno.fetch_gasolineras.return_value = [STATION]
    return SyncService(settings, gas_repo, history_repo or MagicMock(), gobierno, MagicMock(), MemoryStore())


def test_db_write_failure_is_reported_not_hidden_in_memory():
    repo = MagicMock()
    repo.get_snapshot_state.return_value = {"total": 1}
    repo.replace_snapshot.side_effect = RuntimeError("neon down")
    service = make_service(repo)
    with patch.object(module, "is_db_configured", return_value=True), pytest.raises(HTTPException) as error:
        service.perform_sync()
    assert error.value.status_code == 503
    assert not service.memory_mode


def test_partial_download_keeps_previous_data():
    repo = MagicMock()
    repo.get_snapshot_state.return_value = {"total": 11000}
    with pytest.raises(HTTPException):
        make_service(repo).perform_sync()
    repo.replace_snapshot.assert_not_called()


def test_memory_fallback_expires_and_goes_back_to_db():
    service = make_service(MagicMock())
    service.activate_memory_mode("test")
    assert service.memory_mode
    service._memory_until = datetime.now(timezone.utc) - timedelta(seconds=1)
    assert not service.memory_mode


def test_old_ministry_data_is_rejected():
    with pytest.raises(ValueError):
        _check_is_today("01/01/2020 10:00:00")
    _check_is_today(datetime.now(module.SPAIN_TZ).strftime("%d/%m/%Y %H:%M:%S"))
