# Cuenta, avisos, gasto y tendencias — planteamiento

Análisis, nada de esto está construido (23-12-2026). Cuenta hoy: `users` (con `modelo_coche` y combustible), favoritas y marcas en `usuarios-service`.

## Orden propuesto

1. **Guardar ya los precios medios por provincia.** El histórico por estación se borra a los 30 días: lo que no se agregue hoy se pierde.
2. **Repostajes y vehículo** en la cuenta (base del gasto mensual).
3. **Comparar** 2–3 gasolineras.
4. **Avisos.**
5. **Tendencias** en pantalla, cuando haya meses de datos.

## Tendencias por provincia

- Tabla `precios_provincia (fecha, provincia, fuel, media, minimo, estaciones)`, clave `(fecha, provincia, fuel)`, rellenada tras cada sync. Unas 76.000 filas al año.
- Pantalla: línea de 30/90/365 días, mi provincia frente a España, "subiendo / bajando" respecto a la semana anterior.

## Cuenta

| Sección | Contenido |
|---|---|
| Perfil | Nombre, correo, idioma, borrar cuenta |
| Mi vehículo | Combustible, litros del depósito, consumo (L/100 km). Lo usan también Rutas y Comparar, que hoy suponen 50 L |
| Repostajes | Lista y alta rápida |
| Gasto | Por mes: euros, litros, precio medio, consumo real y ahorro frente a la media de la zona |
| Avisos | Qué avisos y en qué dispositivos |

### Repostajes

```
refuels (id, user_id → users ON DELETE CASCADE, fecha, ideess NULL, fuel,
         litros, precio_litro, importe, km NULL, lleno BOOL,
         mediana_zona NULL, created_at)
```

- Alta desde la ficha con estación, combustible y precio ya puestos: se escriben litros **o** importe.
- El consumo real solo se calcula entre dos depósitos llenos con kilómetros.
- `mediana_zona` se guarda al registrar; después no se puede reconstruir.
- Son datos personales: actualizar la política de privacidad, permitir exportar (CSV) y borrar.
- Toca autenticación y migración: se hace en la sesión principal, con `revisor`.

## Comparar

Solo frontend, con `GET /api/gasolineras/lote`. URL `/comparar?ids=1,2,3` para compartir. Filas: precio, distancia, horario, cambio desde ayer y **coste de llenar** (depósito × precio + desvío × consumo), que es lo que decide.

## Avisos

| Canal | A favor | En contra |
|---|---|---|
| Notificación web (recomendado) | Gratis, sin proveedor, llega al móvil | En iPhone exige instalar la PWA (iOS 16.4+) |
| Correo | Funciona en todas partes | Proveedor externo, bajas y entregabilidad |

- Primer aviso: "una favorita ha bajado X céntimos o más". Después: "es la más barata en 30 días".
- Se evalúan tras el sync (06:00 y 14:00), agrupados en **un** aviso al día como máximo.
- Piezas: claves VAPID en Secret Manager, `push_subscriptions` y `alert_rules`, envío desde `usuarios-service` (dependencia `web-push`) por un endpoint interno que llama el sync, y un manejador `push` en el service worker.
- Requiere cuenta. Las claves y el endpoint interno son cambios de nube y de seguridad: necesitan aprobación.

## Decisiones tuyas

1. ¿Notificación web primero, sin correo?
2. ¿Registro de repostajes solo con cuenta? (recomendado)
3. ¿Empiezo por guardar las medias por provincia? Es pequeño y no tiene interfaz.
