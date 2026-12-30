# TankGo v2 — Features por construir

Estado verificado contra `origin/master` `3d0b44d` (23-12-2026). El producto deseado está en [SPEC.md](SPEC.md), lo que existe en [ARQUITECTURA.md](ARQUITECTURA.md), la interfaz en [../DESIGN.md](../DESIGN.md). Los IDs `T…` son los de [README.md](README.md).

## Cómo planear una feature

1. Lee su ficha y las secciones de SPEC que cita.
2. Localiza el código con `graphify` a partir de "Punto de partida".
3. Comprueba que la ficha sigue siendo cierta; si no, corrígela.
4. Si depende de una decisión abierta (D1–D7 en README), pregunta antes de planear.
5. El plan lleva: criterios de aceptación comprobables, archivos a tocar, contrato de API y migración si los hay, textos en es/en/eu, tests que fallarían sin el cambio y cómo se despliega sin romper la versión en producción.

Cuenta, avisos, gasto, comparar y tendencias están analizados en [PLAN-cuenta.md](PLAN-cuenta.md).

## Orden propuesto

`F5-0` → `T2.1` → `T1.4` → `T2.2`/`T2.3` → `T4.5`/`T4.6` → `T5.x`. Lo primero son los datos engañosos; después, pantallas nuevas.

## A. Que no mienta

### F5-0 · Quitar la fuga del modelo (T2.4) — hecha

- **Problema:** `diff_1d` y `diff_7d` usan el precio a predecir.
- **Punto de partida:** `prediction-service/main.py` → `add_features`, `forecast_7d`.
- **Aceptación:** cambiar `y_t` no altera ninguna variable de la fila `t`; entrenar y predecir generan las variables con la misma función; hay un test (el servicio no tiene ninguno todavía).

### T2.1 · Búsqueda en servidor — hecha (provincia, marca y precio en `/cerca` y `/markers`; el mapa no filtra por provincia)

- **Problema:** el listado pide las 100 más cercanas y ordena por precio en el navegador; los filtros de provincia y municipio trabajan sobre lo cargado. En el mapa, los grupos colorean y rotulan siempre con gasolina 95 aunque se elija otro combustible.
- **Punto de partida:** `gasolineras_repository.py` (`nearby_rows`, `cluster_markers`), `routes/gasolineras.py`, `api/gasolineras.ts`, `pages/Gasolineras.tsx`, `pages/MapaGasolineras.tsx`.
- **Alcance:** `GET /api/v2/stations` (SPEC §4); `fuel` en `/markers`.
- **Aceptación:** "la más barata en 10 km" coincide con la consulta directa a la BD; se ordena antes de paginar; con diésel, los grupos muestran el mínimo de diésel; la API actual sigue respondiendo igual (la usan voz y MCP).

### T1.4 · Registro de ejecuciones y validación del snapshot — parcial

- **Hay:** `/snapshot` con `is_stale`, `DataFreshness`, estado en `/admin`.
- **Falta:** tabla `sync_runs`, rechazo de snapshots anómalos, fecha de negocio en `Europe/Madrid` (el histórico usa la fecha UTC), recuperación del modo memoria.
- **Punto de partida:** `services/sync_service.py`, `repositories/history_repository.py`, `schema.sql`.
- **Aceptación:** cada sync deja una fila con estado y recuento; un snapshot muy corto no reemplaza al anterior; un fallo de BD se recupera sin reiniciar.

## B. Saber si es barata

### T2.2 · Comparación con la zona — hecha; falta comparar con mis favoritas

- **Alcance:** `GET /api/v2/stations/{id}/comparison` (puesto, percentil, mediana, mínimo, muestra). SPEC §2.2.
- **Aceptación:** combustible y radio configurables; con muestra pequeña se dice y no se da percentil.

### T2.3 · Favoritas en lote — hecha

- **Problema:** `pages/Favoritos.tsx` pide cada estación por separado con `fetch` directo.
- **Alcance:** `POST /api/v2/stations/batch` (hasta 50 IDs, precio y cambio desde ayer) y función en `src/api/`.
- **Aceptación:** una sola petición; más de 50 IDs da error de validación.

## C. Nueva app

### T4.3 · Filtros en la URL — hecha
Ubicación y buscador ya funcionan. **Aceptación:** combustible, marcas y orden viven en la URL; compartir o volver atrás los conserva.

### T4.4 · Mapa ↔ lista con la misma búsqueda — hecha
Depende de T2.1. **Aceptación:** cambiar de vista no cambia resultados ni filtros.

### T4.5 · Ficha de estación — hecha; falta la media provincial en el histórico y la comparación con favoritas
Depende de T2.2. **Punto de partida:** `map/StationDetail.tsx`, `GasolineraDetalle.tsx`, `HistorialPrecios.tsx`. SPEC §2.2.

### T4.6 · Panel de favoritas — parcial
Hay favoritas destacadas en el mapa. Depende de T2.3. SPEC §2.3, incluidas favoritas sin cuenta.

### T4.7 · Preferencias, tema oscuro y offline — hecha
Tema, offline, y depósito y consumo del perfil en ficha, comparar y rutas (50 L y 6,5 L/100 km si faltan).

### T4.8 · E2E móvil, accesibilidad y rendimiento
`frontend-client/tests/e2e/`. Objetivos en SPEC §3.

### Navegación
SPEC §2 pide **Mapa · Favoritas · Ruta · Yo**; hoy es Mapa · Lista · Recarga · Rutas · Yo. Decidir al hacer T4.4 y T4.6.

### D-1 · Unificar el color de marca — hecha
Sustituir `#000C74` y `#29296b` por el token de `index.css`. **Aceptación:** la búsqueda de ambos valores en `src/` no da resultados.

## D. Operación y admin

| ID | Falta | Punto de partida |
|---|---|---|
| T0.4–T0.6 | CI único que corra en PR contra `v2`, proteger `master`, BD local para pruebas | `.github/workflows/`, `docker-compose.yml` |
| T1.3 | Rellenar días perdidos | API histórica del Ministerio |
| T1.5, T1.6 | Sentry y monitor externo | [OPERACION.md](OPERACION.md) §4 |
| T2.5 | Histórico largo (hoy 30 días) | `HISTORY_RETENTION_DAYS`, Parquet en GCS |
| T3.2 | Ejecuciones y servicios en `/admin` (tras T1.4) | `pages/Admin.tsx` |
| T3.3 | Error real de la predicción | `prediction_forecasts` + `precios_historicos` |
| T3.4 | Acciones (sync, exportar, predecir) con confirmación y registro | tabla `admin_actions` nueva |

T1.7 y T1.8 son de seguridad: ver README.

## E. Predicción v2 (tras F5-0 y T2.5)

| ID | Qué | Hecho cuando |
|---|---|---|
| T5.1 | Evaluación avanzando en el tiempo | Error por horizonte frente a "sin cambios", media móvil y ARIMA |
| T5.2 | Modelo global que predice el cambio | Mejora a "sin cambios"; si no, no se publica |
| T5.3 | `prediction_runs` y versión del modelo | Cada predicción es trazable |
| T5.4 | "Reposta hoy / Puedes esperar / Sin cambios claros" (hecho en ficha; falta en favoritas) | En ficha y favoritas, con ahorro, fecha y fiabilidad |

Detalle en SPEC §6.

**Medido en diciembre de 2026** (`prediction-service/experimentos/`, 25 semanas): el modelo por estación acierta bastante menos que "sin cambios" y el consejo está apagado. Un modelo global que predice el cambio empata (+0,3 % G95, +1,5 % gasóleo). El precio mayorista solo ayuda si llega con 2 días de retraso; con FRED (semanal) no. Siguiente paso: una fuente diaria.

## F. Después (sin especificar)

Hecho: comparador de 2–3 estaciones (`/comparar`). Pendiente: alertas de precio (push), compartir, gasto mensual, tendencias por provincia. Antes de planear una hay que añadirle ficha aquí.

## Fuera de alcance

Pagos, suscripciones, app nativa, precios aportados por usuarios y funciones de voz nuevas.
