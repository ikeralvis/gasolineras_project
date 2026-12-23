---
paths:
  - "prediction-service/**"
---

# Predicción

- Prohibido usar en la fila `t` nada que dependa del precio a predecir (`y_t`). Hay un fallo así en `diff_1d` y `diff_7d` (T2.4).
- Entrenar y predecir usan **la misma función** de variables.
- Nunca partas los datos al azar: evaluación avanzando en el tiempo.
- Toda métrica se compara con "el precio no cambia".
- Rellenar huecos con `ffill` se registra; no uses `bfill` sobre el objetivo.
- Fija semillas y guarda la versión del modelo con cada predicción.
- No escribas en la base de datos real desde pruebas.
- Especificación: `v2/SPEC.md` §6.
