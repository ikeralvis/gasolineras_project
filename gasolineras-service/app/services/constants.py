"""Constantes de dominio para gasolineras."""
from datetime import timezone
from zoneinfo import ZoneInfo

KEY_DIRECCION = "Dirección"
KEY_ROTULO = "Rótulo"
KEY_P95 = "Precio Gasolina 95 E5"
KEY_P95_PREMIUM = "Precio Gasolina 95 E5 Premium"
KEY_P98 = "Precio Gasolina 98 E5"
KEY_GASOLEO_A = "Precio Gasoleo A"
KEY_GASOLEO_B = "Precio Gasoleo B"
KEY_GASOLEO_PREMIUM = "Precio Gasoleo Premium"
KEY_DIESEL_RENOVABLE = "Precio Diésel Renovable"

# Whitelist de combustibles: el id de API es lo único que llega del usuario.
# Las columnas SQL salen de aquí, nunca del texto de la petición.
FUEL_PRICE_COLUMNS = {
    "g95": "precio_95_e5",
    "g98": "precio_98_e5",
    "diesel": "precio_gasoleo_a",
    "dieselPlus": "precio_gasoleo_premium",
}
FUEL_HISTORY_COLUMNS = {
    "g95": "p95",
    "g98": "p98",
    "diesel": "pa",
    "dieselPlus": "pp",
}
DEFAULT_FUEL = "g95"

try:
    SPAIN_TZ = ZoneInfo("Europe/Madrid")
except Exception:  # pragma: no cover
    SPAIN_TZ = timezone.utc
