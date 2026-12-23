---
paths:
  - "frontend-client/**"
---

# Frontend

- Skills de diseño y web: tabla de `CLAUDE.md`. Consulta `modern-web-guidance` antes de escribir HTML, CSS o JS de cliente.
- Tokens, componentes y movimiento: `DESIGN.md`.
- Móvil primero. Comprueba 320, 375, 430 y 768 px sin desbordes.
- Altura con `dvh` y flex/grid; nada de `calc(100dvh - 60px)` ni `overflow: hidden` para tapar fallos. Respeta `safe-area-inset`.
- Los datos del servidor se piden desde `src/api/`; no hagas `fetch` sueltos en componentes.
- No filtres ni ordenes en cliente un conjunto recortado: eso va en el servidor.
- Textos en `src/i18n/locales/{es,en,eu}.json`.
- Accesibilidad: foco visible, objetivos táctiles de 44 px, el color nunca es la única señal.
- Un componente nuevo no debería pasar de unas 300 líneas; extrae hooks y subcomponentes.
- Tests con Vitest y Testing Library; flujos principales con Playwright (`tests/e2e/`).
- Gestor de paquetes: pnpm. No generes `package-lock.json`.
