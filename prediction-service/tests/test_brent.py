import io

import main


def test_lee_el_csv_de_fred_con_la_columna_nueva(monkeypatch):
    csv = "observation_date,DCOILBRENTEU\n2026-12-14,84.28\n2026-12-15,.\n2026-12-16,83.10\n"
    real = main.pd.read_csv
    monkeypatch.setattr(main.pd, "read_csv", lambda _url, **kw: real(io.StringIO(csv), **kw))

    brent = main.load_brent()

    assert list(brent["brent"]) == [84.28, 84.28, 83.10]
