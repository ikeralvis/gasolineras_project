# TankGo v2 — Plan

Fecha: 10-12-2026. Este es el punto de entrada. Todo lo de la v2 sale de aquí.

| Documento | Para qué |
|---|---|
| [ARQUITECTURA.md](ARQUITECTURA.md) | Qué existe hoy: servicios, API, datos, flujos, rutas |
| [SPEC.md](SPEC.md) | Qué tiene que hacer la v2: producto, API, datos, predicción |
| [FEATURES.md](FEATURES.md) | Qué falta, ficha a ficha, y cómo planearlo |
| [../DESIGN.md](../DESIGN.md) | Sistema de diseño de la interfaz |
| [ANALISIS.md](ANALISIS.md) | Diagnóstico del 10-12-2026 (foto histórica, parte ya resuelta) |
| [OPERACION.md](OPERACION.md) | CI/CD, GCloud, Cloudflare, observabilidad, seguridad, dependencias |
| [../CLAUDE.md](../CLAUDE.md) | Instrucciones que cargan los agentes en cada sesión |
| `../.claude/` | Reglas, skills y agentes |

`CLAUDE.md` y `.claude/` están fuera de `v2/` porque Claude Code solo los carga desde ahí.

## Objetivo

Una app **mapa primero** que responda en segundos: *¿dónde reposto, es barata y me conviene hacerlo hoy?* Con datos fiables, que avisa cuando algo falla y que se desarrolla con agentes con tests y CI.

## Principios

1. **Evolucionar, no reescribir.** El código sigue en sus carpetas actuales; `v2/` solo guarda documentación.
2. Nada se muestra si no es fiable: datos con fecha, predicción solo si mejora a "sin cambios".
3. Cada tarea llega con tests y se comprueba al final contra sus criterios de aceptación.
4. Cada fase se puede desplegar sola.

## Cómo trabajan los agentes

```
Tú eliges tarea (T1.2)
   │
Un agente: lee plan y spec, fija criterios de aceptación,
   │       carga las skills que necesite y escribe código y tests
   │
/verificar sobre el resultado final (máx. 2 intentos)
   │
commit en v2 ──► (tanda lista) PR v2 → master ──► CI ──► tú haces merge
```

Se lanza con `/tarea-v2 T1.2`.

No hay roles fijos de programador y revisor ni delegación obligatoria: según [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/) (L. Martin, 8-12-2026), eso suele añadir coste sin mejorar el resultado. El agente puede delegar cuando compense, y para cambios delicados existe `revisor` como segunda mirada opcional. Las cifras del artículo salen de un banco de pruebas pequeño, así que conviene contrastarlo con nuestras propias tareas.

## Fases y tareas

Marcar `[x]` al hacer merge. Última revisión: 15-12-2026 (hasta las PR 33 y 34). Lo parcial sigue sin marcar y dice qué falta.

### F0 — Base para trabajar con agentes (CI en verde)

- [x] T0.1 `CLAUDE.md`, reglas, skills, agentes y esta carpeta
- [x] T0.2 Arreglar tests y lint: `auth.test.ts` no carga, ESLint no arranca, `npm test` del gateway apunta a un archivo que no existe — hecho (1d80104)
- [x] T0.3 Arreglar `typecheck.yml` (usa npm; el frontend usa pnpm) y reactivar el audit de seguridad — hecho (a4c5099, b38de73)
- [ ] T0.4 CI único con jobs por servicio: lint, tipos, tests, build, imagen Docker. Debe correr también en PR contra `v2` (hoy solo `master`/`main`)
- [ ] T0.5 Proteger `master` (PR obligatorio y checks) y activar Dependabot o Renovate
- [ ] T0.6 Entorno local reproducible: tests de Python en Docker y PostgreSQL local para no tocar Neon

**Hecho cuando:** un PR de prueba pasa todos los checks.

### F1 — Reactivar y ver qué pasa

- [ ] T1.1 Acceso de solo lectura a GCloud (ver OPERACION §2) *(necesita tu intervención)*
- [x] T1.2 Averiguar por qué no hay sync desde el 2-12 y arreglarlo — el Ministerio cambió de host; hay datos de nuevo desde el 15-12
- [ ] T1.3 Rellenar los días perdidos
- [ ] T1.4 Tabla `sync_runs`, validación del snapshot y fecha única (Europe/Madrid) — parcial: `is_stale`, fecha de captura y alerta de frescura (desactivada hasta desplegar); falta `sync_runs`
- [ ] T1.5 Sentry en frontend y servicios
- [ ] T1.6 Monitor externo y alertas
- [ ] T1.7 Cloudflare: revisar la configuración de la zona (OPERACION §3) — parcial: cabeceras de seguridad en PWA y gateway
- [ ] T1.8 Comprobar y cerrar la protección de los endpoints de sync

**Hecho cuando:** 7 días seguidos con datos del día y un fallo provocado en pruebas genera aviso.

### F2 — Que no mienta, y API v2

- [ ] T2.1 Búsqueda en servidor (SPEC §4)
- [ ] T2.2 Comparación de una estación con su zona y tus favoritas
- [ ] T2.3 Endpoint de favoritas en lote
- [ ] T2.4 Corregir la fuga de datos del modelo
- [ ] T2.5 Histórico largo (decidir almacenamiento)
- [x] T2.6 Actualizar dependencias por tandas (OPERACION §6) — hecho (frontend, Node 24, Python 3.13)

**Hecho cuando:** "la más barata en 10 km" coincide con la consulta directa a la BD.

### F3 — Panel de administración

- [x] T3.1 API `/api/admin/*` con `is_admin` verificado en servidor — hecho en `/api/usuarios/admin/*`; el permiso sale de `users.is_admin` en la BD en cada petición, sin lista de correos (#29, #32)
- [ ] T3.2 Vista de datos, ejecuciones y servicios — parcial: usuarios, altas, marcas y estado de la descarga (#34); faltan ejecuciones (`sync_runs`) y servicios
- [ ] T3.3 Vista de predicción: fecha, cobertura y error real — parcial: fecha, antigüedad y cobertura (#34); falta el error real
- [ ] T3.4 Acciones: sync, reexportar, lanzar predicción (con confirmación y registro)

### F4 — Nueva app (mapa primero)

- [ ] T4.0 Prototipo de la pantalla principal y decisión Leaflet o MapLibre *(la apruebas tú)*
- [x] T4.1 Estructura de pantalla y hoja deslizable — hecho
- [x] T4.2 Marcadores con logo y precio; agrupado — hecho (logo, precio y clusters)
- [ ] T4.3 Ubicación, buscador y filtros en la URL — parcial: ubicación y buscador hechos; los filtros aún no van en la URL
- [ ] T4.4 Cambio mapa ↔ listado con la misma búsqueda
- [ ] T4.5 Ficha de estación con comparación y gráficos
- [ ] T4.6 Panel de favoritas — parcial: favoritas destacadas en el mapa; falta el panel
- [ ] T4.7 Preferencias, tema oscuro y PWA offline — parcial: iconos PWA e iOS; faltan tema oscuro y comprobar el offline
- [x] T4.9 Descuento y saldo de socio por marca (#30; no estaba en el plan)
- [ ] T4.8 E2E en móvil, accesibilidad y rendimiento; revisión con `modern-web-guidance`

### F5 — Predicción v2

- [ ] T5.1 Evaluación avanzando en el tiempo contra líneas base
- [ ] T5.2 Modelo global y predicción del cambio por horizonte
- [ ] T5.3 Registro de cada ejecución y error real
- [ ] T5.4 "Reposta hoy / espera" en ficha y favoritas

T5.1 puede empezar en cuanto exista T2.5.

### F6 — Extras

Alertas de precio (push), comparador de 2–3 estaciones, compartir, gasto mensual, tendencias por provincia.

### Seguridad (transversal)

Auditoría con la skill `security-audit` al cerrar F1 (superficie actual) y antes de publicar F4.

## Decisiones tuyas pendientes

| # | Decisión | Propuesta | Antes de |
|---|---|---|---|
| D1 | ¿Producto real o entrega del PFG? | Define coste, alertas y voz | F1 |
| D2 | ¿Mantener 7 servicios o agrupar? | Mantener en v2; revisar tras F3 con datos de coste | F3 |
| D3 | Presupuesto mensual (Cloud Run, Neon, Sentry, Gemini) | Planes gratuitos al principio | F1 |
| D4 | Voz y MCP | Congelar hasta F4 | F2 |
| D5 | Motor del mapa | Decidir con el prototipo | F4 |
| D6 | Entorno de staging | Sí, mínimo para frontend y gateway | F2 |
| D7 | Ramas antiguas (`snyk-fix-*`, `copilot/*`, `appmod/*`) | Revisar y borrar | F0 |
