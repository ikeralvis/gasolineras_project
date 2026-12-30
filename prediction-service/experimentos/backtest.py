"""Banco de pruebas del modelo de predicción. Todo se mide avanzando en el tiempo y contra "el precio no cambia".

Datos (una vez, con sesión de gcloud):
    mkdir -p experimentos/datos
    gcloud storage cp -r "gs://datos-parquet-prediccion/precios-gasolineras/snapshot_date=*" experimentos/datos/
Uso:
    python experimentos/backtest.py --combustible g95 --estaciones 200 [--actual 10] [--ids 15158,152]
"""
import argparse
import glob
import re
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

AQUI = Path(__file__).resolve().parent
COMBUSTIBLES = {"g95": "Precio Gasolina 95 E5", "goa": "Precio Gasoleo A"}
MAYORISTA = {"g95": "DGASUSGULF", "goa": "DDFUELUSGULF"}  # $/galón, golfo de EE. UU.
H = 7  # días que se predicen
RETRASO_MERCADO = 7  # FRED publica estas series una vez por semana; con menos se mira al futuro


def _numero(serie):
    return pd.to_numeric(serie.astype(str).str.replace(",", ".", regex=False), errors="coerce")


def cargar_precios(datos, combustible):
    """Matriz días x estaciones (NaN donde no hay dato) y ficha de cada estación según el último fichero."""
    columna, dias = COMBUSTIBLES[combustible], {}
    ficheros = sorted(glob.glob(f"{datos}/snapshot_date=*/*.parquet"))
    if not ficheros:
        raise SystemExit(f"No hay parquet en {datos}")
    for f in ficheros:
        d = pd.read_parquet(f)
        if "IDEESS" not in d.columns or columna not in d.columns:
            continue
        d = d.drop_duplicates("IDEESS").set_index("IDEESS")
        dias[pd.Timestamp(re.search(r"snapshot_date=([\d-]+)", f).group(1))] = _numero(d[columna]).astype("float32")
        ultimo = d
    m = pd.DataFrame(dias).T.sort_index()
    m = m.where((m > 0.5) & (m < 3.5)).reindex(pd.date_range(m.index.min(), m.index.max()))
    lat, lon = _numero(ultimo["Latitud"]), _numero(ultimo["Longitud"])
    info = pd.DataFrame({
        "provincia": ultimo["Provincia"],
        "marca": ultimo["Rótulo"].astype(str).str.upper().str.split().str[0],
        "zona": (lat / 0.05).round().astype(str) + "_" + (lon / 0.07).round().astype(str),  # celdas de ~5 km
    }).reindex(m.columns).fillna("?")
    return m, info


def fred(serie):
    d = pd.read_csv(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={serie}")
    d.columns = ["fecha", "v"]
    return pd.to_numeric(d.set_index(pd.to_datetime(d["fecha"]))["v"], errors="coerce").dropna()


def cargar_mercado(combustible):
    """Brent y precio mayorista en €/L, por día natural."""
    cambio = fred("DEXUSEU")
    dias = pd.date_range("2024-01-01", pd.Timestamp.today().normalize())
    cambio = cambio.reindex(dias).ffill()
    return {
        "brent": fred("DCOILBRENTEU").reindex(dias).ffill() / cambio / 158.987,
        "mayorista": fred(MAYORISTA[combustible]).reindex(dias).ffill() / cambio / 3.785411,
    }


def variables(m, info, mercado):
    """Variables por grupo. Nada de la fila t depende de precios posteriores a t."""
    y = m.ffill(limit=7)
    nacional = y.median(axis=1)

    def mediana_de(grupo):
        return y.T.groupby(info[grupo]).transform("median").T

    provincia = mediana_de("provincia")
    cambia, sin_cambio, cuenta = (y.diff().abs() > 0.0005).to_numpy(), np.zeros(y.shape, "float32"), np.zeros(y.shape[1])
    for i in range(len(y)):
        cuenta = np.where(cambia[i], 0, cuenta + 1)
        sin_cambio[i] = np.minimum(cuenta, 60)

    base = [(y - y.shift(k)).to_numpy() for k in (1, 3, 7, 14, 30)]
    base += [(y - provincia).to_numpy(), ((y - provincia) - (y - provincia).shift(7)).to_numpy(), sin_cambio]
    comunes = [(nacional - nacional.shift(k)).to_numpy() for k in (1, 7, 14)] + [y.index.dayofweek.to_numpy(float)]

    def externas(nombre, pasos):
        serie = mercado[nombre].reindex(y.index).shift(RETRASO_MERCADO)
        margen = nacional - serie * 1.21
        return [(serie - serie.shift(k)).to_numpy() for k in pasos], (margen - margen.rolling(60, min_periods=20).mean()).to_numpy()

    brent, margen_brent = externas("brent", (5, 10, 20, 40))
    mayorista, margen_mayorista = externas("mayorista", (3, 7, 14, 28))
    local = []
    for grupo in ("marca", "zona"):
        med = mediana_de(grupo)
        local += [(med - med.shift(1)).to_numpy(), (med - med.shift(7)).to_numpy(), (y - med).to_numpy()]
    # Las de 2 dimensiones son por estación; las de 1, iguales para todas.
    return {"base": base + comunes + brent + [margen_brent], "mayorista": mayorista + [margen_mayorista], "local": local}


def _filas(bloques, real, visto, origenes, columnas):
    x, objetivo, claves = [], [], []
    for t in origenes:
        for h in range(1, H + 1):
            if t + h >= len(real):
                break
            c = columnas[visto[t, columnas] & visto[t + h, columnas]]
            if len(c):
                x.append(np.column_stack([v[t, c] if v.ndim == 2 else np.full(len(c), v[t]) for v in bloques] + [np.full(len(c), h)]))
                objetivo.append(real[t + h, c] - real[t, c])
                claves.append(pd.DataFrame({"e": c, "t": t, "h": h}))
    return np.vstack(x).astype("float32"), np.concatenate(objetivo).astype("float32"), pd.concat(claves, ignore_index=True)


def modelo_global(m, grupos, variantes, entrenar, evaluar, origenes, parametros=None):
    """Un LightGBM para todas las estaciones que predice el cambio de precio. Se reentrena cada 4 semanas."""
    parametros = {"objective": "huber", "alpha": 0.01, "num_leaves": 31, "learning_rate": 0.03,
                  "min_data_in_leaf": 500, "feature_fraction": 0.8, "seed": 0, "verbose": -1, **(parametros or {})}
    real, visto, salida = m.to_numpy("float64"), m.notna().to_numpy(), []
    for i in range(0, len(origenes), 4):
        bloque = origenes[i:i + 4]
        partes = None
        for nombre, usa in variantes.items():
            bloques = [v for g in usa for v in grupos[g]]
            x, objetivo, _ = _filas(bloques, real, visto, range(45, bloque[0] - H + 1, 3), entrenar)
            xe, ye, claves = _filas(bloques, real, visto, bloque, evaluar)
            claves["real"] = ye if partes is None else partes["real"]
            partes = claves if partes is None else partes
            partes[nombre] = lgb.train(parametros, lgb.Dataset(x, objetivo), 300).predict(xe)
        salida.append(partes)
    return pd.concat(salida, ignore_index=True)


def modelo_actual(m, estaciones, origenes):
    """El de producción (main.py): un modelo por estación, 180 días, predicción recursiva."""
    sys.path.insert(0, str(AQUI.parent))
    import main

    brent_usd = fred("DCOILBRENTEU")
    brent = pd.DataFrame({"fecha": brent_usd.index, "brent": brent_usd.to_numpy()}).set_index("fecha").asfreq("D").ffill().reset_index()
    filas = []
    for e in estaciones:
        for t in origenes:
            tramo = m.iloc[max(0, t - 179):t + 1, e]
            if tramo.count() < 60:
                continue
            tramo = tramo[tramo.first_valid_index():].ffill()
            ts = pd.DataFrame({"fecha": tramo.index, "y": tramo.to_numpy(float)})
            b = brent[brent["fecha"] <= ts["fecha"].iloc[-1]]
            modelos, _, columnas = main.train_lgbm(ts, b, quantiles=((0.5, "mid"),))
            pred = main.forecast_7d(modelos, ts, columnas, b)["precio_predicho"].to_numpy()
            filas += [(e, t, h + 1, pred[h] - ts["y"].iloc[-1]) for h in range(H)]
    return pd.DataFrame(filas, columns=["e", "t", "h", "actual"])


def resumen(d, modelos, umbral=0.01):
    """Error en céntimos/L y qué pasaría siguiendo el consejo "espera" cuando se prevé bajar `umbral` o más."""
    d = d.reset_index(drop=True)
    salida = {}
    for nombre in ["sin_cambios", *modelos]:
        pred = 0 if nombre == "sin_cambios" else d[nombre]
        error = (pred - d["real"]).abs()
        fila = {"dia1": 100 * error[d.h == 1].mean(), "dia7": 100 * error[d.h == 7].mean(), "media": 100 * error.mean(),
                "mejora_%": 100 * (1 - error.mean() / d["real"].abs().mean())}
        if nombre != "sin_cambios":
            mejor = d.loc[d.groupby(["e", "t"])[nombre].idxmin()]
            ganado = -mejor.loc[mejor[nombre] <= -umbral, "real"]
            fila |= {"esperar_%": 100 * len(ganado) / len(mejor), "acierto_%": 100 * (ganado > 0).mean(), "gana_cts": 100 * ganado.mean()}
        salida[nombre] = fila
    return pd.DataFrame(salida).T.round(2)


def preparar(m, n_evaluar, n_entrenar, semanas, ids=()):
    """Estaciones con datos suficientes, repartidas entre entrenar y evaluar, y orígenes semanales."""
    ultimo = len(m) - 1 - H
    origenes = [t for t in range(ultimo - 7 * (semanas - 1), ultimo + 1, 7) if m.iloc[t].notna().any()]
    tramo = m.iloc[origenes[0]:].dropna(how="all")
    validas = np.flatnonzero(tramo.notna().mean().to_numpy() > 0.9)
    validas = np.random.default_rng(0).permutation(validas)
    evaluar = m.columns.get_indexer(list(ids)) if ids else validas[:n_evaluar]
    entrenar = validas[n_evaluar:n_evaluar + n_entrenar]
    if (np.asarray(evaluar) < 0).any():
        raise SystemExit("Alguna estación de --ids no está en los datos")
    return np.asarray(evaluar), entrenar, origenes


VARIANTES = {"base": ["base"], "con_mayorista": ["base", "mayorista"], "con_local": ["base", "local"],
             "todo": ["base", "mayorista", "local"]}


def main_cli():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--combustible", choices=COMBUSTIBLES, default="g95")
    p.add_argument("--estaciones", type=int, default=200)
    p.add_argument("--entrenar", type=int, default=800)
    p.add_argument("--semanas", type=int, default=26)
    p.add_argument("--actual", type=int, default=0, help="compara también con el modelo de producción en N estaciones (lento)")
    p.add_argument("--ids", default="", help="IDEESS a evaluar, separados por comas")
    a = p.parse_args()

    m, info = cargar_precios(AQUI / "datos", a.combustible)
    mercado = cargar_mercado(a.combustible)
    evaluar, entrenar, origenes = preparar(m, a.estaciones, a.entrenar, a.semanas, [s for s in a.ids.split(",") if s])
    d = modelo_global(m, variables(m, info, mercado), VARIANTES, entrenar, evaluar, origenes)
    print(f"{a.combustible}: {len(evaluar)} estaciones, {len(origenes)} semanas, céntimos/L")
    print(resumen(d, VARIANTES).to_string())
    if a.actual:
        comun = d.merge(modelo_actual(m, evaluar[:a.actual], origenes), on=["e", "t", "h"])
        print(f"\nMisma muestra que el modelo de producción ({comun.e.nunique()} estaciones)")
        print(resumen(comun, ["actual", *VARIANTES]).to_string())


if __name__ == "__main__":
    main_cli()
