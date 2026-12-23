---
paths:
  - "gateway-hono/**"
  - "usuarios-service/**"
  - "gasolineras-service/**"
  - "recomendacion-service/**"
  - "voice-assistant-service/**"
---

# Backend

- SQL siempre parametrizado. Capas: rutas → servicios → repositorios.
- Endpoints internos o de admin: autorización comprobada en el servicio y también en el gateway, y **cerrada por defecto** si falta configuración.
- No devuelvas mensajes de excepción ni URL internas al cliente.
- Valida entradas (Pydantic o esquema) y pon límites de tamaño y paginación.
- Ordena antes de limitar; una consulta paginada necesita `ORDER BY`.
- Cambios de esquema como migración versionada, compatible con la versión desplegada.
- Logs sin tokens, correos ni coordenadas de usuarios.
- Tests: pytest o Vitest, sin llamar a servicios externos reales.
