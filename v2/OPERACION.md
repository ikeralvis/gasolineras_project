# TankGo v2 — Operación

CI/CD, accesos, Cloudflare, observabilidad, seguridad y dependencias.

## 1. CI/CD

### Estado a 10-12-2026

| Qué | Estado |
|---|---|
| Tests Python, JS e integración | En verde en el último commit (4-09) |
| TypeScript (`typecheck.yml`) | **Falla**. El workflow hace `npm ci` y el frontend no tiene `package-lock.json` (usa pnpm). Los logs ya han caducado, así que la causa es deducida |
| Audit de seguridad | **Desactivado por inactividad** desde noviembre; la última ejecución falló en los 6 jobs |
| Tests del frontend | No corren en CI. En local: 7 pasan, `auth.test.ts` no carga |
| Lint del frontend | ESLint 10 no arranca por el formato de la configuración |
| Gateway | `npm test` llama a `test-gateway.js`, que no existe |
| `usuarios-service` en local | 148 tests pasan |
| Despliegue | `cloudbuild-*.yaml` por servicio. No he comprobado qué los dispara |

### Objetivo

- **PR:** por cada servicio tocado: lint, tipos, tests, build e imagen. E2E de Playwright en móvil si cambia el frontend. Audit de dependencias y de secretos.
- **Merge a `master`:** despliegue a staging, smoke test y paso a producción con aprobación.
- Mantener Cloud Build para desplegar, o pasar a GitHub Actions con Workload Identity Federation (sin claves JSON). Decidir en T0.4.
- Cobertura que no puede bajar; objetivo inicial 60 % backend y 50 % frontend.
- Los cron de GitHub se desactivan tras 60 días sin actividad: **no usarlos para vigilar producción**.

## 2. Acceso a GCloud

`gcloud` no está instalado en este equipo, así que todavía no hay acceso.

Pasos que haces tú (yo no introduzco credenciales):

```powershell
winget install Google.CloudSDK
```

```powershell
gcloud auth login
```

```powershell
gcloud config set project TU_PROYECTO
```

Para los agentes conviene una cuenta de servicio **de solo lectura** usada por suplantación, no tu usuario con permisos de propietario:

- Roles: `roles/run.viewer`, `roles/logging.viewer`, `roles/monitoring.viewer`, `roles/cloudscheduler.viewer`, `roles/cloudbuild.builds.viewer`. Sin acceso a valores de secretos.
- Activarla: `gcloud config set auth/impersonate_service_account CUENTA`

Con eso se puede revisar: Cloud Scheduler, logs, ejecuciones del job de predicción, revisiones y variables de Cloud Run, y disparadores de Cloud Build. Cualquier cambio en la nube lo apruebas tú.

Alternativa sin instalar nada: iniciar sesión en la consola web en el navegador integrado.

## 3. Cloudflare

### Visto desde fuera (10-12-2026)

| Comprobación | Resultado |
|---|---|
| DNS | Zona en Cloudflare; `tankgo.dev` y `api.tankgo.dev` van por el proxy |
| Reto | Ambos responden `403` con `cf-mitigated: challenge` a `curl`. En navegador cargan |
| `www.tankgo.dev` | No resuelve |
| Correo | Sin registros MX ni DMARC |

La configuración interna (reglas, SSL, WAF) no se ve desde fuera.

### A revisar en el panel

- [ ] Qué provoca el reto (Security → Events): Bot Fight Mode, "Under Attack" o regla propia.
- [ ] No lanzar retos a la API: una llamada `fetch` no puede resolverlos. Usar límites de peticiones.
- [ ] Cron y monitores: que el scheduler llame a la URL `run.app` con OIDC, y permitir al monitor externo con una regla acotada.
- [ ] SSL/TLS en **Full (strict)**, HSTS y "Always Use HTTPS".
- [ ] Caché: activos estáticos con hash; respuestas públicas de precios con TTL corto; nunca `/api/usuarios`.
- [ ] DNS: DNSSEC, CAA, redirigir `www`, y SPF `-all` con DMARC `reject` si el dominio no envía correo.

Para automatizarlo: token de API de solo lectura limitado a la zona, guardado en variable de entorno, nunca en el repo.

## 4. Observabilidad y alertas

| Necesidad | Propuesta | Nota |
|---|---|---|
| Errores y rendimiento | **Sentry** en frontend, gateway, usuarios, gasolineras, recomendación y job | Sin datos personales ni coordenadas; subir source maps en CI |
| Disponibilidad y frescura | Monitor externo sobre `/health` y `/api/gasolineras/snapshot` (`is_current`) | Requiere resolver §3 |
| Jobs y cron | Alertas de Cloud Monitoring ante fallo, y "no ha corrido en 26 h" | La segunda es la que habría avisado ahora |
| Trazas | ID de petición desde el gateway y logs en JSON | |
| Visitas | Cloudflare Web Analytics | Sin cookies |
| Uso del producto | PostHog (región UE) o Umami | Eventos: búsqueda, abrir ficha, cómo llegar, favorita |
| Analítica de precios | Consultas sobre Parquet con BigQuery o DuckDB | Tendencias por provincia y marca |
| Agente de voz | Langfuse, que ya está en las dependencias | |
| Costes | Alerta de presupuesto en GCP | |

Avisos por correo o Telegram. Cada alerta debe tener una nota de qué mirar. Actualizar la página de privacidad al añadir Sentry o analítica.

### Incidente 2026-12 (T1.2): datos sin actualizar

El host `sedeaplicaciones.minetur.gob.es` dejó de responder (503) y el sync diario falló del 03 al 15-12 sin que nadie se enterase. Se cambió `GOBIERNO_API_URL` a `energia.serviciosmin.gob.es` (Cloud Run y código). Proyecto GCP: `tankgo-491615`, región `europe-west1`.

Avisos creados el 15-12-2026 en Cloud Monitoring (proyecto `tankgo-491615`, creados con la API REST porque los componentes `alpha`/`beta` de gcloud no están instalados):

1. **Sync fallido** (activa): métrica de logs `sync_diario_fallido` (`daily-sync-export` con estado 5xx) y alerta si hay una o más en 1 h.
2. **Sin sync correcto en 23 h** (activa desde el 30-12-2026): métrica de logs `sync_diario_ok` y condición de ausencia. No consulta la base de datos.

El monitor de disponibilidad sobre `/api/gasolineras/snapshot` se borró el 30-12-2026: hacía una consulta cada 2,5 min, Neon no se suspendía y agotaba las 100 CU-h del mes. Nada periódico debe consultar la base de datos.

El sync (`Sincronizacion_diaria`) corre a las 06:30 y 14:30 de Madrid: a las en punto la API del Gobierno responde a veces vacía.
3. **Canal:** correo de la cuenta propietaria. Añadir Telegram o similar más adelante.

Pendiente de entender: el servicio cae a modo memoria por un error de reconexión con Neon y no vuelve a Postgres hasta reiniciar (corregido el origen en `db/connection.py`; falta que el modo memoria se recupere solo).

## 5. Seguridad

1. **Auditoría con la skill `security-audit`** (T1.x): primero las fronteras: auth y cookies, `/api/admin`, endpoints internos, proxy del gateway, CORS, voz (coste y abuso), subida a GCS.
2. En CI: audit de dependencias, escaneo de secretos (gitleaks) y de imágenes (Trivy).
3. Secretos solo en Secret Manager y GitHub Secrets; rotarlos al cerrar F1.
4. Agentes: sin credenciales de producción, GCloud en solo lectura y base de datos local para pruebas.

Pendiente de decidir: un `.claude/settings.json` de proyecto que **deniegue** a los agentes leer `.env` y ejecutar comandos que despliegan o borran. No lo he creado.

## 6. Dependencias

Consultado el 10-12-2026. Una tanda por PR, con tests.

| Tanda | Contenido | Riesgo |
|---|---|---|
| 1 | Parches y menores del frontend (React 19.3, Router 7.18, Axios 1.22, Tailwind 4.3, Recharts 3.11) y de Node (`fastify` 5.12, `hono` 4.13, `ws`) | Bajo |
| 2 | **Runtime:** las imágenes usan Node 20 (sin soporte) y 25 (no LTS): unificar en Node 24 LTS. Hay Python 3.11 y 3.12: unificar. Actualizar nginx 1.25 | Medio |
| 3 | Python web: FastAPI 0.115 → 0.166, uvicorn, pydantic 2.14, httpx, `google-cloud-storage` 3 | Medio |
| 4 | Mayores de Node: `vitest` 5, Hono 5, `@google/genai` 3, `zod` 4, `@fastify/rate-limit` 11, `dotenv` 18 | Alto en genai y Hono |
| 5 | Predicción, junto con F5: pandas 3, numpy 2, LightGBM 4.7, scikit-learn 1.10, yfinance 1.x, pyarrow | Alto |

Además: fijar `pnpm` con `packageManager` (CI usa la 9, en local la 12), y revisar si `three` sigue haciendo falta en la nueva portada.
