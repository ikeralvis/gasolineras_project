"""Sin fugas: las variables de un día no pueden depender del precio de ese día."""
import numpy as np
import pandas as pd

import main


def _ts(n=100):
    fechas = pd.date_range("2026-01-01", periods=n, freq="D")
    return pd.DataFrame({"fecha": fechas, "y": 1.5 + np.sin(np.arange(n) / 9) / 20})


def test_cambiar_el_precio_del_dia_no_altera_sus_variables():
    ts = _ts()
    otro = ts.copy()
    otro.loc[len(otro) - 1, "y"] += 1
    a = main.add_features(ts).iloc[-1].drop("y")
    b = main.add_features(otro).iloc[-1].drop("y")
    pd.testing.assert_series_equal(a, b)


def test_predice_siete_dias_y_no_se_fia_con_poca_historia():
    ts = _ts()
    models, _, cols = main.train_lgbm(ts)
    assert len(main.forecast_7d(models, ts, cols)) == 7
    assert main.beats_no_change(_ts(55)) is False
