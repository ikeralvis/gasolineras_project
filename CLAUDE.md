# TankGo

App (PWA) de precios de carburante en España. En desarrollo de la **v2**, una app con el mapa como pantalla principal que responda dónde repostar, si es barato y si conviene hacerlo hoy. Lee solo lo que toque la tarea:

| Para | Documento |
|---|---|
| Entender lo que existe (servicios, API, datos, flujos) | [v2/ARQUITECTURA.md](v2/ARQUITECTURA.md) |
| Planear algo nuevo | [v2/FEATURES.md](v2/FEATURES.md) |
| Qué debe hacer la v2 | [v2/SPEC.md](v2/SPEC.md) |
| Tocar la interfaz | [DESIGN.md](DESIGN.md) |
| Fases y tareas hechas | [v2/README.md](v2/README.md) |
| CI, nube, Cloudflare, dependencias | [v2/OPERACION.md](v2/OPERACION.md) |

## Mapa del repo

| Carpeta | Qué es | Stack |
|---|---|---|
| `frontend-client/` | PWA | React 19, Vite, TS, Tailwind 4, Leaflet. **pnpm** |
| `gateway-hono/` | API gateway | Hono, JS. npm |
| `usuarios-service/` | Auth y favoritas | Fastify, PostgreSQL. npm |
| `gasolineras-service/` | Precios, histórico, EV, lectura de predicciones | FastAPI |
| `recomendacion-service/` | Rutas | FastAPI |
| `prediction-service/` | Job batch LightGBM (`main.py`) | Python |
| `voice-assistant-service/`, `mcp-gasolineras-server/` | Voz y MCP (opcionales) | Node |

El navegador solo habla con el gateway. `/api/prediction` lo sirve `gasolineras-service` desde la tabla `prediction_forecasts`; el job solo escribe.

## Comandos

```bash
# frontend-client
pnpm install && pnpm type-check && pnpm test:run && pnpm lint && pnpm build
# usuarios-service
npm ci && npm run test:run
# gateway-hono
npm ci && npm test
# gasolineras-service / recomendacion-service (Python 3.13; el job de predicción usa 3.11)
pip install -r requirements.txt && pytest
# todo en local
docker-compose up -d --build
```

Antes de programar o documentar, comprueba que tu rama no va por detrás de producción: `git fetch && git rev-list --count HEAD..origin/master`. Si va por detrás, avisa antes de seguir.

## Cómo trabajar

Una tarea está terminada cuando cumple sus criterios de aceptación, tiene un test que fallaría sin el cambio y `/verificar` pasa sobre el resultado final. Di qué no has podido ejecutar.

Las tareas de código bien acotadas se delegan en subagentes con `model: "haiku"`; la sesión principal reparte, revisa el diff y ejecuta la comprobación antes de darlo por bueno. Dos agentes nunca escriben los mismos archivos. Lo delicado (autenticación, admin, migraciones, modelo de predicción) se hace en la sesión principal, con el agente `revisor` como segunda mirada opcional.

El encargo a un subagente lleva: objetivo, archivos que puede tocar, criterio de aceptación con el comando que lo demuestra, la regla de usar `graphify` antes de buscar y el formato de la respuesta.

## Límites

- **Ramas:** se trabaja en `v2`, con un commit por tarea. El PR `v2` → `master` se abre solo cuando hay una tanda grande lista y la persona lo pide; nunca por un cambio suelto. Fusionar en `master` despliega a producción.
- **Sincronizar:** antes de empezar, `git fetch` y, si `master` avanzó, `git merge origin/master` en `v2`.
- **Commits:** formato `feat: …`, `fix: …`, `chore: …`, sin `Co-Authored-By` ni otra atribución a Claude.
- **Repo público:** pregunta antes de subir detalles de vulnerabilidades sin corregir.
- **Datos reales:** no leas ni escribas `.env`; puede apuntar a la base de datos de producción, así que sync, migraciones y jobs contra ella necesitan permiso.
- **Nube:** GCloud, Cloudflare y producción en solo lectura salvo aprobación explícita.
- **Producto:** textos visibles por i18n (`es`, `en`, `eu`); fechas de negocio en `Europe/Madrid`.

## Skills de apoyo

Están instaladas en el equipo (`~/.claude/skills`), no en el repo: en otra máquina o en CI pueden faltar. Carga la que encaje con lo que estás haciendo, no todas a la vez.

| Skill | Cuándo |
|---|---|
| `impeccable` | Guía principal de diseño de la interfaz: dar forma, criticar, auditar y pulir pantallas |
| `design-taste-frontend` (taste skill) | Dirección visual de la portada y revisión para que no parezca genérica |
| `apple-design` | Gestos, hoja deslizable, arrastre, transiciones interrumpibles |
| `emil-design-eng` | Detalle de componentes y decisiones de animación; `review-animations` para revisarlas |
| `mobile-native` | Que la PWA se sienta nativa: viewport, safe areas, tacto |
| `modern-web-guidance` | Antes de escribir HTML, CSS o JS de cliente |
| `web-design-guidelines` | Revisar interfaz terminada: accesibilidad y UX |
| `security-audit` | Cambios en auth, admin, endpoints internos o proxy. La auditoría completa, solo si se pide |

Si una skill contradice a `v2/SPEC.md` o a `.claude/rules/`, manda el proyecto.

Parte de la documentación antigua (`README` de servicios, `Contexto del proyecto.md`, `docs/pfg-production-analysis.md`) está desfasada. Ante la duda manda el código, luego `v2/`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Ahorro de tokens

Instalado en el equipo, no en el repo (en otra máquina hay que repetirlo):

- **graphify** (`pip install graphifyy` con Python 3.13): grafo del código en `graphify-out/` (ignorado por git; ignora `.venv`, `node_modules`, etc. vía `.graphifyignore`). Consúltalo antes de buscar (`graphify query "…"`) y reconstrúyelo con `graphify update .` tras cambiar código; no usa modelo ni cuesta tokens.
- **RTK** (`winget install rtk-ai.rtk`, hook global con `rtk init -g`): condensa la salida de comandos (tests, git, builds). Si una salida parece incompleta, repite el comando con `rtk bypass <comando>`. `rtk gain` muestra lo ahorrado.
- **ponytail** (plugin `ponytail@ponytail`, alcance de proyecto): reduce código y sobreingeniería. `/ponytail-review` revisa un cambio.

