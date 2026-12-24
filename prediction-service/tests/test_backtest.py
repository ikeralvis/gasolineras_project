"""El banco de pruebas no puede mirar al futuro: cambiar precios posteriores a t no altera las variables de t."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "experimentos"))
import backtest as bt


def test_las_variables_de_un_dia_no_dependen_de_lo_que_viene_despues():
    dias = pd.date_range("2026-01-01", periods=100)
    m = pd.DataFrame(1.5 + np.random.default_rng(0).normal(0, 0.01, (100, 4)), index=dias, columns=list("abcd"))
    info = pd.DataFrame({"provincia": "p", "marca": "m", "zona": "z"}, index=m.columns)
    mercado = {k: pd.Series(np.linspace(0.5, 0.7, 100), index=dias) for k in ("brent", "mayorista")}
    futuro = m.copy()
    futuro.iloc[61:] += 0.3

    antes, despues = bt.variables(m, info, mercado), bt.variables(futuro, info, mercado)

    for grupo in antes:
        for a, b in zip(antes[grupo], despues[grupo]):
            np.testing.assert_allclose(a[:61], b[:61])
