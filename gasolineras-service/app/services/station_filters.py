"""Filtros de búsqueda de estaciones, iguales en SQL y en el modo memoria."""
from typing import NamedTuple, Optional


class StationFilters(NamedTuple):
    provincia: Optional[str] = None
    municipio: Optional[str] = None
    nombre: Optional[str] = None
    marcas: tuple[str, ...] = ()
    precio_max: Optional[float] = None

    @property
    def por_zona(self) -> bool:
        """Con provincia o municipio manda la zona pedida, no el radio alrededor del usuario."""
        return bool(self.provincia or self.municipio)

    def sql(self, price_col: str) -> tuple[str, list]:
        """Condiciones "AND ..." y sus parámetros. price_col: columna de la whitelist."""
        conditions: list[str] = []
        params: list = []
        for column, value in (("provincia", self.provincia), ("municipio", self.municipio), ("rotulo", self.nombre)):
            if value:
                conditions.append(f"{column} ILIKE %s")
                params.append(f"%{value}%")
        if self.marcas:
            conditions.append("rotulo ILIKE ANY(%s)")
            params.append([f"%{m}%" for m in self.marcas])
        if self.precio_max is not None:
            conditions.append(f"{price_col} <= %s")
            params.append(self.precio_max)
        return "".join(f" AND {c}" for c in conditions), params

    def matches(self, row: dict, price_col: str) -> bool:
        rotulo = (row.get("rotulo") or "").lower()
        for column, value in (("provincia", self.provincia), ("municipio", self.municipio)):
            if value and value.lower() not in (row.get(column) or "").lower():
                return False
        if self.nombre and self.nombre.lower() not in rotulo:
            return False
        if self.marcas and not any(m.lower() in rotulo for m in self.marcas):
            return False
        if self.precio_max is not None:
            price = row.get(price_col)
            return price is not None and float(price) <= self.precio_max
        return True
