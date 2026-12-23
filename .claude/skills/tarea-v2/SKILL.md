---
name: tarea-v2
description: Lleva una tarea del plan v2 (por ejemplo T1.4) de principio a fin, con criterios de aceptación y una comprobación final.
disable-model-invocation: true
---

# Tarea v2: $ARGUMENTS

**Objetivo:** dejar la tarea terminada en `v2`, lista para entrar en la siguiente tanda a `master`.

Su contexto está en `v2/README.md` y en su ficha de `v2/FEATURES.md`; consulta `v2/ARQUITECTURA.md`, `v2/SPEC.md`, `v2/OPERACION.md` o `DESIGN.md` según lo que toque. Si depende de una decisión pendiente (D1–D7), pregunta antes de empezar. Trabaja en `v2`, con un commit por tarea.

Antes de programar, escribe los criterios de aceptación comprobables: son la medida de que está hecha.

**Terminada cuando:**

- se cumple cada criterio, con su evidencia;
- hay tests que fallarían sin el cambio;
- `/verificar` pasa sobre el resultado final (salvo los fallos que también ocurren sin el cambio);
- la tarea está marcada en `v2/README.md` y los documentos afectados, actualizados.

Si algo falla, corrige ese fallo concreto. Tras dos intentos sin éxito, explica el bloqueo en vez de insistir.

Push y PR necesitan permiso; el PR a `master` se abre por tandas, no por tarea. El merge lo hace la persona.
