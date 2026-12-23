---
name: verificar
description: Ejecuta tipos, lint, tests y build de los servicios de TankGo que tengan cambios. Úsala antes de dar una tarea por terminada o de abrir un PR.
---

# Verificar

1. Mira qué cambia: `git status --short` y `git diff --stat origin/master...HEAD`.
2. Ejecuta solo lo de las carpetas tocadas:

| Carpeta | Comandos |
|---|---|
| `frontend-client` | `pnpm type-check`, `pnpm test:run`, `pnpm lint`, `pnpm build` |
| `usuarios-service` | `npm run test:run` |
| `gasolineras-service`, `recomendacion-service` | `pytest` con Python 3.13; si el local es otro, usa un contenedor `python:3.13-slim` |
| `gateway-hono` | `npm test`, `node --check` de los archivos cambiados |
| `mcp-gasolineras-server` | `npm run check` |
| `voice-assistant-service` | `npm run check`, `npm run eval` |
| `prediction-service` | tests si existen; si no, dilo |

3. Para cambios de interfaz, además comprueba en navegador a 375 px que no hay desbordes ni errores en consola.
4. Informa en una tabla: comando, resultado, y la salida relevante de lo que falle.

No marques como correcto nada que no hayas ejecutado. Si algo falla, comprueba si también falla sin tu cambio y sepáralo de los fallos nuevos. No desactives ni borres tests para que pase.
