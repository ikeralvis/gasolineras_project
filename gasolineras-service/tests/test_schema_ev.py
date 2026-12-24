import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_el_esquema_tiene_las_columnas_que_guarda_la_recarga():
    schema = (ROOT / "schema.sql").read_text(encoding="utf-8")
    table = re.search(r"CREATE TABLE IF NOT EXISTS charging_points \((.*?)\n\);", schema, re.S)
    assert table, "falta la tabla charging_points"
    columns = {line.split()[0] for line in table.group(1).splitlines() if line.strip()}

    code = (ROOT / "app" / "routes" / "ev_integration.py").read_text(encoding="utf-8")
    used = re.findall(r"INSERT INTO charging_points \((.*?)\)", code, re.S)
    assert used
    for insert in used:
        assert {c.strip() for c in insert.split(",")} <= columns
