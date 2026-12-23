"""Modelos de entrada para endpoints geograficos."""
from typing import Literal, Optional

from pydantic import BaseModel, Field

FuelId = Literal["g95", "g98", "diesel", "dieselPlus"]


class MarkersViewport(BaseModel):
    lat_ne: float = Field(..., ge=-90, le=90)
    lon_ne: float = Field(..., ge=-180, le=180)
    lat_sw: float = Field(..., ge=-90, le=90)
    lon_sw: float = Field(..., ge=-180, le=180)
    zoom: int = Field(..., ge=0, le=22)
    fuel: Optional[FuelId] = None
    marcas: Optional[str] = Field(None, max_length=400)
    precio_max: Optional[float] = Field(None, gt=0)
