# TankGo — Análisis del estado actual y plan de mejoras

Fecha: 10-12-2026

## Cómo leer este documento

Se han revisado los README, `docs/` y solo las piezas de código que afectan a datos, predicción, mapa, listado, favoritos y gráficos, más la web en producción en modo lectura. No es una auditoría completa: quedan fuera voz, MCP, recomendación de rutas, recarga EV y usuarios por dentro.

- **[Comprobado]**: visto en producción o directamente en el código.
- **[Deducido]**: consecuencia lógica del código, sin ejecutarla.
- **[Por confirmar]**: hipótesis que hay que mirar (normalmente en GCP).

---

## 1. Resumen

1. **Los datos en producción están parados.** El último sync es del 2 de diciembre (8 días de retraso) y la app no lo indica en el mapa.
2. **El modelo de predicción tiene una fuga de datos.** Entrena usando el propio precio que quiere predecir.
3. **El listado puede dar respuestas falsas.** "La más barata" se calcula sobre 100 estaciones, no sobre todas las del radio.
4. **El mapa en móvil no informa.** A nivel país salen cientos de círculos solapados y ningún marcador enseña el precio.
5. **No hay forma de enterarse de nada de esto** sin mirar a mano. De ahí que el panel de administración sea una buena primera pieza.

Orden recomendado: **datos → fiabilidad de lo que se muestra → mapa como pantalla principal → predicción → funciones nuevas.**

---

## 2. Estado en producción (10-12-2026) [Comprobado]

| Comprobación | Resultado |
|---|---|
| `/health` | `UP` (usuarios, gasolineras, recomendación, voz); predicción `NOT_CONFIGURED` |
| Estaciones cargadas | 11.555, en PostgreSQL |
| Último sync | `2026-12-01T23:29Z` (2-12 hora de Madrid), `is_current: false` |
| Histórico (estación 15158, pidiendo 365 días) | 30 registros, del 1-11 al 1-12 |
| Predicciones (estaciones 15158, 152, 10889) | Vacío, `run_date: null` |

Sobre las predicciones vacías: solo se calculan para estaciones favoritas, así que probar tres IDs no demuestra que no haya ninguna. Pero la ruta solo devuelve fechas de hoy en adelante, y el job exige datos de menos de 36 h, por lo que con el sync parado es esperable que no haya nada vigente. **[Deducido]**

Que `prediction` salga `NOT_CONFIGURED` es el diseño actual: el gateway reenvía `/api/prediction` a `gasolineras-service`, y el modelo corre como Cloud Run Job.

### Por qué puede haberse parado **[Por confirmar]**

Mirar en este orden:

1. **Cloud Scheduler**: si existe el job diario, está activo y qué respuesta recibe.
2. **A qué URL llama.** `api.tankgo.dev` responde con un reto de Cloudflare a clientes que no son navegador (me pasó con `curl`). Si el cron o un monitor pasan por el dominio público, se quedarían ahí.
3. **Logs de `gasolineras-service`**: fallos al llamar a la API del Ministerio o al exportar a GCS.
4. **El respaldo del gateway no es fiable.** Usa `setInterval` cada 60 minutos, y en Cloud Run un servicio sin peticiones no ejecuta temporizadores (salvo con CPU siempre asignada).

El servicio del Ministerio tiene además consulta por fecha (`EstacionesTerrestresHist`), que serviría para rellenar los días perdidos. No la he probado.

---

## 3. Datos e ingesta

| Problema | Detalle | Nivel |
|---|---|---|
| Sin alertas | Nada avisa si el sync falla. El smoke test de GitHub solo se lanza a mano. | Comprobado |
| Sin registro de ejecuciones | No se guarda cuándo corrió cada sync, cuánto tardó ni cuántas filas trajo. | Comprobado |
| Histórico de 30 días | `HISTORY_RETENTION_DAYS=30` por defecto. El gráfico no puede ir más atrás. | Comprobado |
| Dos fechas distintas | El histórico se guarda con fecha UTC y la frescura se calcula en hora de Madrid. Se ve en producción: sync "del día 2", histórico hasta el día 1. | Comprobado |
| Modo memoria permanente | Si falla una escritura en BD, el servicio pasa a memoria y no vuelve solo hasta reiniciar. | Deducido |
| Sin validación de calidad | No hay control de precios absurdos ni de caídas bruscas en el número de estaciones antes de reemplazar el snapshot. | Deducido (visto `sync_service`, no el parser) |

**Mejoras**

- Tabla `sync_runs` (inicio, fin, estado, filas, error, origen).
- Monitor externo que lea `/api/gasolineras/snapshot` y avise si `is_current` es falso (resolviendo antes lo de Cloudflare).
- Rechazar un snapshot con muchas menos estaciones que el anterior o precios fuera de rango.
- Retención más larga. 11.555 estaciones × 365 días son unos 4,2 millones de filas al año: revisar el límite del plan de Neon, o guardar solo cambios de precio, o diario para favoritas y medias por provincia para el resto.
- Mostrar en la app "Precios actualizados el …" y un aviso visible si están viejos.

---

## 4. Panel de administración

No existe interfaz. Ya hay `is_admin`, el hook `adminOnly` y el listado de usuarios en la API. **[Comprobado]**

### Primera versión (ruta `/admin`)

| Bloque | Qué enseña |
|---|---|
| **Datos** | Último sync y antigüedad (semáforo), estaciones totales, % sin precio por combustible, estaciones que aparecen o desaparecen, últimas ejecuciones con error |
| **Histórico** | Días disponibles y huecos, filas, tamaño |
| **Exportación** | Último Parquet en GCS y su fecha |
| **Predicción** | Fecha de la última ejecución, estaciones cubiertas, hasta qué día llega, **error real frente a lo que pasó** y comparación con "mañana igual que hoy" |
| **Servicios** | El `/health` agregado |
| **Uso** | Usuarios, favoritos, estaciones más seguidas |
| **Acciones** | Forzar sync, reexportar, lanzar predicción (con confirmación) |

Necesita:

- `sync_runs` y `prediction_runs`.
- Un endpoint de estado que exija JWT con `is_admin` **en el servidor**. El secreto interno nunca debe llegar al navegador.
- Guardar las predicciones pasadas (la tabla ya incluye `run_date`) y cruzarlas con `precios_historicos`.

---

## 5. Predicción

Cómo funciona hoy: un LightGBM cuantílico (5/50/95) **por estación y combustible**, solo para favoritas, con retrasos del precio, medias móviles, calendario y Brent; predice 7 días encadenando cada predicción como entrada de la siguiente.

### 5.1 Fuga de datos (lo más grave) **[Comprobado en código]**

En `prediction-service/main.py`, `add_features`:

```python
df_feat["diff_1d"] = df_feat["y"].diff(1)   # y_t - y_{t-1}
df_feat["diff_7d"] = df_feat["y"].diff(7)   # y_t - y_{t-7}
```

Como `lag_1` es `y_{t-1}`, se cumple `y_t = lag_1 + diff_1d`: **la respuesta está dentro de las entradas**. Al predecir no se conoce `y_t`, y `forecast_7d` mete en su lugar la diferencia del día anterior. El modelo aprende una cosa y en producción recibe otra; tenderá a prolongar el último movimiento, y el error se acumula en los 7 pasos. **[Deducido]**

Arreglo inmediato: calcular ambas diferencias sobre `y.shift(1)` y ajustar `forecast_7d` igual.

### 5.2 Otros problemas

| Problema | Detalle |
|---|---|
| No se compara con lo trivial | No hay referencia "el precio no cambia". Sin ella no se sabe si el modelo aporta algo. |
| Las métricas guardadas ya eran flojas | En las salidas del notebook, de 6 casos ARIMA fue mejor en 5 y LightGBM solo en 1. La cobertura del intervalo iba de 0 % a 100 %. Son muy pocos casos. |
| `diff_brent_7` y `roll_std_7` distintos | Se calculan de una forma al entrenar y de otra al predecir. |
| Brent de FRED siempre falla | El CSV usa la columna `observation_date` y el código pide `DATE`. Cae siempre a yfinance. |
| Brent en dólares | No se tiene en cuenta el cambio EUR/USD. |
| Huecos ocultos | `ffill().bfill()` rellena días sin datos como si el precio no hubiera cambiado. |
| Modelo cargado y descartado | Se descarga el modelo guardado y se reentrena igualmente; `FORCE_RETRAIN` no hace nada. |
| Cobertura mínima | Solo favoritas, y hacen falta 60 días de historia. |
| Calendario descoordinado | La guía propone job semanal para un horizonte de 7 días: el último día casi no queda predicción vigente. Revisar la programación real. |
| Despliegue incompleto | `cloudbuild-prediccion.yaml` solo actualiza la imagen del job; variables y programación quedan fuera del repo. |

### 5.3 Cómo mejorarlo, por pasos

1. Corregir la fuga.
2. **Evaluación honesta**: validación avanzando en el tiempo, sobre cientos de estaciones, por horizonte (1 a 7 días), contra "sin cambios", media móvil y ARIMA. Métricas: error en céntimos, acierto de la dirección y cobertura del intervalo.
3. Predecir el **cambio** de precio, no el precio, con un modelo por horizonte en lugar de encadenar.
4. Probar un **modelo global** (todas las estaciones juntas, con marca, provincia y posición respecto a su zona). Tiene muchos más datos que 11.000 modelos pequeños y cubre estaciones sin historia larga.
5. Añadir Brent en euros con retrasos de 1 a 4 semanas y festivos u operaciones salida.
6. **Regla de publicación**: si no mejora a "sin cambios", no se muestra.

### 5.4 Cómo enseñarlo

Hoy solo aparece en Favoritos, y la tarjeta "mejor opción" elige el mínimo predicho entre todas las estaciones y días, lo que tiende a premiar el error más optimista. No compara con el precio de hoy. **[Comprobado / Deducido]**

Propuesta: una recomendación simple por estación, **"reposta hoy" / "puedes esperar" / "sin cambios claros"**, con el ahorro estimado en euros para tu depósito, la fecha del cálculo y la fiabilidad reciente. Y llevarla también al detalle de la estación.

---

## 6. Listado y búsqueda

| Problema | Detalle | Nivel |
|---|---|---|
| "Más barata" engañosa | `/cerca` devuelve las **100 más cercanas**; luego el navegador ordena por precio. En una ciudad, el radio de 50 km que se ve no es real. | Comprobado |
| Sin ubicación, 100 de 11.555 | `/api/gasolineras` sin `limit` devuelve 100, sin orden definido. Los filtros trabajan solo sobre esas. | Comprobado |
| Desplegables incompletos | Provincias y municipios salen de lo cargado, no del total. | Comprobado |
| Filtrado en el navegador | Todo el filtrado y orden se hace en cliente. | Comprobado |
| Ordenar por precio alterna | El mismo botón cambia el sentido; es fácil acabar viendo las más caras. | Comprobado |

**Propuesta**

- Una búsqueda en servidor: zona o radio, combustible, marcas, abierto ahora (ya existe `horario_parsed`), orden por precio, distancia o **coste real** (precio × litros + desvío), con paginación.
- Un único buscador (dirección, municipio, marca) que ignore tildes.
- Filtros reflejados en la URL, para compartir y volver atrás.
- Tarjetas en móvil con precio grande, distancia, abierto/cerrado y diferencia frente a la media de la zona.

---

## 7. Mapa como pantalla principal (PWA)

### Hoy

- A zoom de país en móvil: "611 clusters" solapados que tapan el mapa. **[Comprobado]**
- Ningún marcador enseña precio. El servidor ya envía el precio mínimo por grupo y no se usa. **[Comprobado]**
- Sin selector de combustible ni filtros; el orden y el agrupado usan siempre gasolina 95. **[Comprobado]**
- Cabecera fija de unos 126 px y barra inferior que tapa parte del mapa y la atribución (375×812). **[Comprobado]**
- La altura usa números fijos (`calc(100dvh-60px)`), origen típico de desbordes. **[Comprobado]**
- `/` lleva al listado si hay sesión y a la portada si no; nunca al mapa. **[Comprobado]**

### Diseño propuesto

```
┌──────────────────────────────┐
│ [🔍 Buscar…            ] (⚙) │  flotante sobre el mapa
│ [95] [Diésel] [Abiertas] […] │  chips
│                              │
│        1,45   1,52           │  marcadores con precio y color
│    1,49          1,41 ★      │  (barato → caro en tu zona)
│                          (◎) │
├──────────── ▔▔ ──────────────┤
│ Hoja deslizable: lista       │  3 alturas: asomada, media, completa
│ sincronizada con el mapa     │
├──────────────────────────────┤
│  Mapa · Favoritos · Ruta · Yo│
└──────────────────────────────┘
```

- El mapa ocupa todo; la barra y la hoja usan `env(safe-area-inset-*)`.
- Lista y mapa son **la misma búsqueda**, con los mismos filtros.
- Detalle dentro de la hoja, sin cambiar de página.
- Gasolina y recarga EV como capas del mismo mapa.
- A zoom bajo, precio medio por provincia en vez de cientos de círculos.
- Recordar posición, zoom y filtros.

### PWA

- No hay `runtimeCaching`: la API no se guarda, así que **sin conexión no hay precios** aunque el README anuncie soporte offline. **[Comprobado]** Cachear favoritas y última zona, mostrando su fecha.
- `orientation: portrait-primary` impide girar (soporte en el coche).
- Separar los iconos `any` y `maskable`.
- Aviso propio para instalar y para nueva versión.
- Limpieza menor: `dragging={!isTouchDevice}` no tiene efecto (Leaflet solo lee el valor inicial, y el arrastre queda activo). Conviene quitarlo.

---

## 8. Favoritos, personalización y gráficos

### Favoritos

- Se pide el detalle de cada favorita por separado. Conviene un endpoint en lote. **[Comprobado]**
- Añadir: cambio desde ayer, la más barata ahora, orden manual, grupos ("casa", "trabajo", "viaje"), verlas en el mapa.
- Favoritas sin cuenta (en el dispositivo) y sincronización al registrarse.
- Alertas de precio con notificaciones push.

### Personalización

Combustible (también sin cuenta), litros del depósito y consumo (en rutas se envían **50 L fijos**), radio habitual, marcas y descuentos por tarjeta (**precio efectivo**), pantalla de inicio, capas del mapa y tema oscuro. El README anuncia modo oscuro, pero no he encontrado un tema de aplicación. **[Comprobado]**

### Gráficos

| Gráfico | Mejora |
|---|---|
| Histórico | Un combustible por defecto (el tuyo), media provincial como referencia, mínimo y máximo marcados, rangos 7/30/90/365 solo cuando haya datos |
| Predicción | Unir histórico real y predicción en la misma línea, intervalo como banda sombreada (no barras superpuestas), máximo 2–3 estaciones |
| Ambos | Colores distinguibles (hoy son varios azules y morados), textos traducidos (hay frases en español fijas en el componente de predicción), versión legible en móvil |

---

## 9. Funciones: mantener, mejorar, añadir

| Función | Decisión |
|---|---|
| Mapa, listado, detalle | **Rehacer** como una sola experiencia |
| Favoritos | **Mejorar** |
| Predicción | **Arreglar y evaluar** antes de ampliar |
| Rutas | **Mejorar**: depósito y consumo reales; valorar abrirla sin cuenta |
| Recarga EV | **Integrar** como capa |
| Voz y MCP | **Congelar** hasta tener lo anterior; revisar su coste |
| Portada | **Simplificar** para quien ya usa la app |

Nuevas, por valor frente a esfuerzo:

1. Coste real de ir a cada gasolinera (precio, desvío y litros).
2. Alertas de bajada en favoritas.
3. "¿Reposto hoy o espero?".
4. Compartir una gasolinera o búsqueda.
5. Comparador de 2–3 estaciones.
6. Registro de repostajes y gasto mensual.
7. Medias y tendencia por provincia (también aporta SEO).

---

## 10. Otros problemas detectados

- `.claude/settings.local.json` y `gateway-hono/testResults_20260525_191458.json` están en git y normalmente no deberían.
- Documentación desfasada:
  - El README enlaza `docs/TESTING_CI_GUIDE.md`, que no está en el repo.
  - El README de gasolineras habla de MongoDB.
  - `docs/pfg-production-analysis.md` dice que no hay CI y que se despliega en Render.
  - El README del frontend describe el token en `localStorage`; el principal, en cookie httpOnly. Comprobar cuál es cierto.
- Archivos muy grandes que conviene partir al rediseñar: `gateway-hono/src/index.js` (~1.100 líneas), `VoiceAssistantWidget.tsx`, `Rutas.tsx`, `Gasolineras.tsx`.

---

## 11. Plan por fases

| Fase | Contenido | Se da por hecha cuando |
|---|---|---|
| **0. Reactivar** | Averiguar por qué no sincroniza, rellenar días perdidos, monitor externo, revisar protección del sync | `is_current: true` varios días seguidos y llega un aviso si falla |
| **1. Que no mienta** | Búsqueda en servidor, corregir la fuga del modelo, fecha única, "actualizado el…" | "Más barata en 10 km" coincide con la consulta a la BD |
| **2. Panel admin** | `sync_runs`, `prediction_runs`, vista `/admin` | Se ve el estado de datos y predicción sin entrar en GCP |
| **3. Mapa primero** | Nueva pantalla principal, marcadores con precio, hoja deslizable, caché offline | Probado en móvil real, sin desbordes |
| **4. Predicción v2** | Evaluación, modelo global, recomendación simple | Mejora medida frente a "sin cambios" |
| **5. Extras** | Personalización, alertas, comparador, gasto | Según uso |

El panel va en la fase 2, pero las tablas de ejecuciones conviene crearlas ya en la fase 0 para empezar a acumular datos.

## 12. Preguntas abiertas

- ¿El objetivo sigue siendo el PFG o ahora es un producto para usuarios reales? Cambia el peso de coste, alertas y voz.
- ¿Hay presupuesto para Cloud Run, Neon y Gemini?
- ¿Cuántos usuarios y favoritas hay? Condiciona la predicción por favoritas.
- ¿Existen todos los Parquet diarios en GCS? Son la base para reentrenar y evaluar.
