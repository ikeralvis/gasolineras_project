# TankGo — Especificación del sistema actual

Describe lo que **ya existe**. Lo que se quiere construir está en [SPEC.md](SPEC.md) y [FEATURES.md](FEATURES.md).

Verificado contra `origin/master` `3d0b44d` (23-12-2026). Si el código y este documento no coinciden, manda el código: corrige el documento.

## 1. Mapa de servicios

```
PWA (React) ──HTTPS──► gateway-hono ──┬─► usuarios-service (Fastify) ──► PostgreSQL
                                      ├─► gasolineras-service (FastAPI) ─► PostgreSQL/PostGIS, GCS
                                      ├─► recomendacion-service (FastAPI)
                                      ├─► voice-assistant-service (Node, HTTP y WebSocket)
                                      └─► Nominatim (geocodificación)

prediction-service (Cloud Run Job) ──► prediction_forecasts ◄── lee gasolineras-service
mcp-gasolineras-server: servidor MCP aparte (opcional)
```

| Carpeta | Stack | Imagen base | Tests |
|---|---|---|---|
| `frontend-client` | React 19, Vite 8, TS, Tailwind 4, Leaflet, pnpm | build `node:25`, nginx 1.28 | Vitest, Playwright, oxlint |
| `gateway-hono` | Hono | `node:24` | `node --test test/` |
| `usuarios-service` | Fastify | `node:24` | Vitest |
| `gasolineras-service` | FastAPI | `python:3.13` | pytest |
| `recomendacion-service` | FastAPI | `python:3.13` | pytest |
| `prediction-service` | LightGBM, batch | `python:3.11` | no tiene |
| `voice-assistant-service` | Node | `node:24` | `npm run check`, `npm run eval` |
| `mcp-gasolineras-server` | Node | `node:24` | `npm run check` |

## 2. API

El navegador solo habla con el gateway (`gateway-hono/src/index.js`).

| Prefijo público | Destino |
|---|---|
| `/api/usuarios/*` | usuarios-service (`modules/proxyUsuarios.js`) |
| `/api/auth/google/verify`, `/api/auth/logout` | gestionado en el gateway |
| `/api/gasolineras`, `/api/gasolineras/*` | gasolineras-service (`/gasolineras/*`) |
| `/api/prediction/*`, `/api/charging/*` | gasolineras-service |
| `/api/recomendacion/*`, `/api/recomendaciones/*`, `/api/routing/*` | recomendacion-service |
| `/api/voice/*` | voice-assistant-service |
| `/api/geocoding/search`, `/reverse` | gateway contra Nominatim |
| `/health`, `/openapi.json` | gateway |

### Gasolineras (`app/routes/gasolineras.py`)

| Ruta | Comportamiento |
|---|---|
| `POST /markers` | Viewport. Con zoom bajo devuelve grupos (máx. 1500); con zoom ≥ 13, estaciones (máx. 2000, ordenadas por precio de 95) |
| `GET /` | Filtros `provincia`, `municipio`, `precio_max`, `skip`, `limit` (100 por defecto). Sin `ORDER BY` |
| `GET /cerca` | `lat`, `lon`, `km`, `limit` (100, máx. 500). Las más cercanas |
| `GET /snapshot` | Frescura: `age_hours`, `is_stale` (más de 30 h) |
| `GET /count`, detalle, historial, cercanas de una estación, estadísticas | Lectura |
| `POST /sync`, `/ensure-fresh`, `/export-raw-parquet`, `/daily-sync-export` | Internas (cabecera `X-Internal-Secret`) |

### Usuarios (prefijo `/api/usuarios`)

| Ruta | Función |
|---|---|
| `POST /register`, `/login`, `/logout` | Cuenta (JWT en cookie) |
| `GET`, `PATCH`, `DELETE /me` | Perfil |
| `GET`, `POST /favoritos`; `DELETE /favoritos/:ideess`; `/reconcile`, `/all-ideess`, `/stats` | Favoritas |
| `GET /marcas-favoritas`; `PUT`, `DELETE /marcas-favoritas/:marca` | Marcas y beneficios de socio |
| `GET /` y `GET /admin/overview` | Solo admin |

El permiso de admin se lee de `users.is_admin` en cada petición (`hooks/authHooks.js`), no del token.

### Predicción, rutas y recarga

- `GET /api/prediction/batch`, `/status`, `/health`. `batch` devuelve solo la última ejecución de cada estación, con `fiable`.
- `POST /recomendacion/ruta`, `GET /recomendacion/…` (cercanas, combustibles); `POST /routing/directions`, `/matrix`.
- `POST /api/charging/markers`, `GET /api/charging/details/{id}`.

## 3. Datos

PostgreSQL con PostGIS. No hay sistema de migraciones: el esquema está en `*/schema.sql` y `usuarios-service/init.sql`, con `ALTER TABLE … IF NOT EXISTS`.

| Tabla | Clave | Contenido |
|---|---|---|
| `gasolineras` | `ideess` | Snapshot actual: rótulo, municipio, provincia, `geom`, horario (texto y JSON), 7 precios |
| `precios_historicos` | `(ideess, fecha)` | `p95, p95p, p98, pa, pb, pp, pdr`. Retención `HISTORY_RETENTION_DAYS` (30) |
| `prediction_forecasts` | `(ideess, fuel, forecast_date, run_date)` | Predicción y márgenes |
| `users` | `id` | Cuenta, `is_admin`, coche y combustible |
| `user_favorites` | `(user_id, ideess)` | Favoritas |
| `user_brand_preferences` | `(user_id, marca)` | `es_socio`, `descuento_cent_litro`, `saldo_pct` |

Nombres de combustible en la API: claves del Ministerio (`Precio Gasolina 95 E5`, `Precio Gasoleo A`…) con coma decimal. En el frontend se traducen en `lib/stations.ts`.

## 4. Flujos

**Sync.** Cloud Scheduler (`Sincronizacion_diaria`) llama a las 06:00 y 14:00 Europe/Madrid con `force_sync=true`. La llamada a `/daily-sync-export`: descarga del Ministerio (`GOBIERNO_API_URL`) → reemplaza `gasolineras` → poda el histórico → inserta el día (`HISTORICAL_SCOPE`, `all` por defecto) → exporta Parquet a GCS. Rechaza datos del Ministerio que no sean de hoy o una descarga de menos de la mitad de estaciones, y escribe el histórico antes que el snapshot. Si falla la escritura responde 503 y se conservan los datos anteriores; el **modo memoria** solo cubre lecturas con la BD caída y se reintenta Neon a los 60 s (`services/sync_service.py`).

**Predicción.** `prediction-service/main.py` lee los Parquet, elige estaciones (`SOURCE_MODE`: lista o favoritas), entrena un LightGBM cuantílico por estación y combustible y escribe 7 días. Marca `fiable` si en las últimas semanas el modelo acertó más que suponer "sin cambios"; si no, la app no aconseja. El job añade esa columna él mismo.

**Mapa.** `pages/MapaGasolineras.tsx` pide `/markers` por viewport y calcula en cliente los terciles de precio, la distancia y el orden; la lista muestra como máximo 80 tarjetas.

**Precio de socio.** `lib/pricing.ts#effectivePrice`: resta céntimos por litro y después el porcentaje de saldo.

## 5. Frontend

| Ruta | Página | Sesión |
|---|---|---|
| `/` | `MapaGasolineras` | no |
| `/info` | `Home` | no |
| `/gasolineras`, `/gasolinera/:id` | listado y ficha | no |
| `/recarga` | `MapaRecarga` | no |
| `/comparar?ids=` | `Comparar` (2–3 estaciones) | no |
| `/rutas`, `/favoritos`, `/profile` | | sí |
| `/admin` | `Admin` (carga diferida) | sí + `is_admin` |
| `/login`, `/register`, `/faq`, `/legal`, `/privacy`, `/accessibility` | | no |

- Peticiones: `src/api/*` sobre `apiFetch` (`api/http.ts`); autenticación además en `services/auth.ts` (axios).
- Estado: `contexts/` (auth, ubicación) y `hooks/`.
- Claves de `localStorage`: `gas_last_location`, `tg_fuel`, entre otras.
- i18n: `i18n/locales/{es,en,eu}.json`.
- PWA: `vite.config.ts` (`autoUpdate`, sin caché de la API).

## 6. CI y despliegue

- GitHub Actions corre en push y PR contra `master`/`main`: tests JS y Python, integración, `typecheck.yml` (tipos, lint, tests del frontend), auditoría de dependencias y evaluación de la voz. `smoke-test.yml` es manual.
- Cloud Build: un `cloudbuild-*.yaml` por servicio, proyecto `tankgo-491615`, región `europe-west1`. **Fusionar en `master` despliega.**
- Local: `docker-compose up -d --build`.

## 7. Cómo explorar sin gastar contexto

`graphify query "…"` para preguntas amplias; `graphify def|callers|importers|tests NOMBRE` para búsquedas concretas; `graphify update .` tras cambiar código.

## Precios por combustible, zona y lote

`fuel` es `g95` (por defecto), `g98`, `diesel` o `dieselPlus`.

- `POST /api/gasolineras/markers`: `fuel` opcional.
- `GET /api/gasolineras/cerca?orden=distancia|precio&fuel=`: ordena antes de limitar.
- `GET /api/gasolineras/{id}/comparacion?fuel=&radio_km=`: puesto y mediana de la zona (con menos de 5 estaciones no hay puesto).
- `GET /api/gasolineras/lote?ids=` (hasta 50): favoritas con el cambio desde ayer.

- `GET /api/gasolineras/cerca` y `POST /markers` admiten `marcas` y `precio_max`; `/cerca` además `provincia`, `municipio` y `nombre` (con provincia o municipio no se limita por radio).
- `GET /api/gasolineras/localidades`: provincias y sus municipios.

Mapa y lista comparten búsqueda en la URL y la sesión (`hooks/useSharedFilters.ts`).

El frontend guarda sin conexión la última respuesta del mapa (`lib/offline.ts`) y el service worker cachea los GET de `/api/gasolineras`.

## Vehículo y repostajes

`usuarios-service`: `GET/PUT /api/usuarios/vehiculo` y `GET/POST /api/usuarios/repostajes`, `DELETE /api/usuarios/repostajes/{id}`. Tablas `user_vehicle` y `refuels`.

La base de datos no se migra al desplegar: hay que ejecutar `usuarios-service/migrations/002_perfil_repostajes.sql`. Sin ella, estas rutas responden 503 y el resto funciona.
