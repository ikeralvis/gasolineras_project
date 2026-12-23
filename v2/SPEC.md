# TankGo v2 — Especificación

Borrador para ir ajustando. Los problemas que la motivan están en [ANALISIS.md](ANALISIS.md).

## 1. Usuario y trabajos principales

Conductor en España, con el móvil, a menudo con prisa.

1. Ver las gasolineras a mi alrededor y su precio.
2. Saber si una es barata **de verdad**.
3. Revisar mis habituales de un vistazo.
4. Decidir si reposto hoy.

Sin cuenta se puede hacer todo lo anterior. La cuenta sirve para sincronizar y recibir alertas.

## 2. Pantallas

Navegación: **Mapa · Favoritas · Ruta · Yo**. `/` abre el mapa. La portada de presentación queda en `/info`.

### 2.1 Mapa (principal)

- Centrado en tu ubicación. Sin permiso: última posición guardada, o buscador con España de fondo. El permiso no bloquea nada.
- Marcador: **logo de marca + precio** de tu combustible. Sin logo, iniciales.
- Color según el precio frente a lo visible en tu zona (barata, normal, cara), acompañado de texto o icono, no solo color.
- A zoom bajo: grupos con precio mínimo; a zoom país, media por provincia. Nunca marcadores solapados tapando el mapa.
- Buscador flotante (dirección, municipio, marca) y chips: combustible, abiertas, marcas, recarga EV.
- Hoja inferior con tres alturas y la lista de lo que se ve en el mapa.
- Botón **Mapa ↔ Lista**: misma búsqueda y filtros.

Requisitos de maquetación (guía `css-layout` de `modern-web-guidance`):

- Altura con `dvh` y rejilla/flex, sin restar píxeles fijos.
- `env(safe-area-inset-*)` en barra y hoja.
- `overscroll-behavior: contain` en la hoja.
- No usar `overflow: hidden` para tapar desbordes ni `100vw`.
- Sin desbordes a 320, 375, 430 y 768 px, en vertical y horizontal.

### 2.2 Ficha de estación

1. Marca, dirección, distancia, abierta/cerrada y cómo llegar.
2. **¿Es barata?**
   - Frente a la zona (radio configurable): puesto, "más barata que el 80 %", diferencia con la mediana.
   - Frente a tus favoritas: diferencia con la más barata.
   - En euros para tu depósito, y descontando el desvío.
3. Recomendación de repostaje (§6).
4. Histórico con la media provincial.
5. "Precio del *fecha*".

### 2.3 Favoritas

- Resumen arriba: la más barata hoy y cuánto ahorras con ella.
- Tarjetas: logo, precio, cambio desde ayer, minigráfico de 30 días, abierta, recomendación.
- Grupos (casa, trabajo, viaje), orden manual, verlas en el mapa.
- Sin cuenta se guardan en el dispositivo y se fusionan al registrarse.

### 2.4 Ruta

La función actual, usando depósito y consumo del usuario en vez de 50 L fijos.

### 2.5 Yo

Combustible, depósito, consumo, radio, marcas y descuentos, tema, pantalla de inicio, idioma, alertas, borrar cuenta.

### 2.6 Admin (`/admin`)

| Vista | Contenido |
|---|---|
| Datos | Antigüedad del último sync (semáforo), totales, % sin precio, altas y bajas, huecos del histórico |
| Ejecuciones | `sync_runs` y `prediction_runs` con errores |
| Predicción | Última fecha, cobertura, error por horizonte frente a "sin cambios" |
| Servicios | Salud y enlaces a Sentry y GCP |
| Uso | Usuarios, favoritas, estaciones más seguidas |
| Acciones | Sync, reexportar, predecir; con confirmación y registro de quién y cuándo |

## 3. Requisitos no funcionales

| Área | Objetivo |
|---|---|
| Frescura | Datos del día antes de las 08:00; aviso si pasan 26 h |
| Rendimiento (móvil) | LCP < 2,5 s, INP < 200 ms, CLS < 0,1 |
| API | Búsqueda y marcadores p95 < 500 ms sin arranque en frío |
| Offline | Favoritas y última zona visibles con su fecha |
| Accesibilidad | WCAG 2.2 AA; todo lo del mapa también en la lista |
| Idiomas | es, eu, en; ningún texto fijo en componentes |
| Privacidad | La ubicación no se guarda en servidor ni va a analítica o Sentry |

## 4. API v2

Contratos orientativos; se fijan en la tarea correspondiente, con tests de contrato.

| Endpoint | Función |
|---|---|
| `GET /api/v2/stations` | `bbox` o `lat,lon,radius`; `fuel`, `brands`, `open_now`, `sort=price\|distance\|real_cost`, `cursor`. El orden se aplica a **todo** el área antes de paginar |
| `GET /api/v2/stations/{id}/comparison` | `fuel`, `radius`: puesto, percentil, mediana, mínimo, muestra |
| `POST /api/v2/stations/batch` | Hasta 50 IDs con precio actual y cambio |
| `GET /api/v2/stations/{id}/advice` | Recomendación, ahorro estimado, `run_date`, fiabilidad |
| `GET /api/admin/status` | Estado agregado; solo admin |
| `POST /api/admin/actions/{sync\|export\|predict}` | Solo admin |

La API actual se mantiene mientras la usen la voz, el MCP o clientes antiguos de la PWA.

## 5. Datos

| Tabla | Campos principales |
|---|---|
| `sync_runs` | inicio, fin, origen, estado, filas, rechazadas, error |
| `prediction_runs` | inicio, fin, versión del modelo, estaciones, métricas, error |
| `admin_actions` | usuario, acción, momento, resultado |
| `precios_historicos` | ya existe; ampliar retención |
| `prediction_forecasts` | ya existe; añadir versión del modelo |

- Fecha de negocio: **Europe/Madrid** en todo.
- Un snapshot se rechaza si trae mucho menos del número habitual de estaciones o precios fuera de rango (umbrales a fijar con datos reales).
- Archivo completo en Parquet (GCS); PostgreSQL sirve lo que usa la app.
- Migraciones versionadas en el repo (hoy son `schema.sql` y SQL suelto).

## 6. Predicción v2

**Pregunta que responde:** ¿cambiará el precio lo suficiente en los próximos días como para esperar o adelantar?

- Objetivo: cambio respecto a hoy, a 1–7 días, un modelo por horizonte.
- Modelo global (todas las estaciones): marca, provincia, posición frente a la zona, cambios recientes propios y de vecinas, calendario y festivos, Brent en euros con retrasos.
- Líneas base obligatorias: sin cambios, media móvil, ARIMA en una muestra.
- Evaluación avanzando en el tiempo, sin mirar el futuro. Métricas: error absoluto en céntimos, acierto de dirección, cobertura del intervalo.
- **Puerta de publicación:** mejora a "sin cambios" en la evaluación. Si no, la app dice "sin cambios claros".
- Tests que impidan fugas: ninguna variable de la fila `t` puede depender del precio que se predice; mismas funciones para entrenar y predecir.
- Cobertura: todas las estaciones con historia suficiente, no solo favoritas.

En pantalla: **Reposta hoy / Puedes esperar / Sin cambios claros**, con ahorro en euros, fecha de cálculo y, en un desplegable, el gráfico con histórico y banda de incertidumbre.

## 7. Fuera de alcance en v2

Pagos, planes de suscripción, app nativa, precios aportados por usuarios y funciones de voz nuevas.
