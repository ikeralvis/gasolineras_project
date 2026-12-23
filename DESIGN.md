# TankGo — Sistema de diseño

Extraído del código de `origin/master` `3d0b44d`. Fuente de verdad: `frontend-client/src/index.css` y `components/map/`. No hay `tailwind.config`: Tailwind 4 con variables CSS.

## Principios

1. Móvil primero y con prisa: el precio es el dato más grande de la pantalla.
2. El mapa es la pantalla; los controles flotan sobre él.
3. El color nunca es la única señal: siempre con texto o icono.
4. Debe sentirse nativa: hojas arrastrables, pulsación con respuesta, safe areas.

## Color

| Token | Valor | Uso |
|---|---|---|
| `--color-primary` | `#22307a` | Marca: selección, clusters |
| `--color-primary-strong` / `-ink` | `#17245f` / `#121a3a` | Énfasis y títulos |
| `--color-primary-soft` | `#dce4ff` | Fondo de elemento seleccionado |
| `--color-bg`, `--color-text`, `--color-text-muted` | `#eef2ff`, `#16203f`, `#4d5674` | Base de la portada |
| `--color-border` | `rgba(26,38,86,.14)` | Bordes |
| `--tg-cheap` / `-soft` | `#15803d` / `#dcfce7` | Barata |
| `--tg-mid` / `-soft` | `#b45309` / `#fef3c7` | Normal |
| `--tg-high` / `-soft` | `#b91c1c` / `#fee2e2` | Cara |
| Ámbar (`amber-*`, `#f59e0b`) | | Socio y marca propia |

"Barata/normal/cara" son terciles de los precios visibles (`computeTiers`).

Colores de marca de las gasolineras: `src/data/brands.ts`, único registro de logos.

**Color de marca.** Uno solo: `var(--color-primary)` (`#22307a`). El manifiesto PWA (`vite.config.ts`) lo repite como literal porque no lee variables CSS.

Tema oscuro: sigue al sistema, con elección en la barra (escritorio), en el pie y en los filtros del mapa (móvil). Tokens en `src/theme/tokens.css`; no uses colores fijos en componentes.

## Tipografía

`Manrope Variable` (`@fontsource-variable/manrope`), con `letter-spacing: -0.005em`.

| Uso | Clases |
|---|---|
| Precio en tarjeta | `tg-num text-xl font-extrabold` |
| Nombre de estación | `text-[15px] font-bold` |
| Secundario | `text-xs text-slate-500` |
| Etiquetas y chips | `text-[10px] font-bold` |
| Barra inferior | `text-[11px]` |

Los precios llevan cifras tabulares (`tg-num`), 3 decimales y coma (`formatPrice`). Los `input` miden 16 px para que iOS no haga zoom.

## Forma, elevación y materiales

- Radios: `rounded-full` (chips, pines), `rounded-xl` (controles), `rounded-2xl` (tarjetas y paneles).
- `tg-glass` (controles flotantes), `tg-sheet` (hoja), `tg-dock` (barra inferior), `tg-panel` (desplegables). Todos translúcidos con desenfoque y opacos con `prefers-reduced-transparency`.
- Las clases `landing-*` son solo de la portada.

## Movimiento

- Curva `--tg-ease: cubic-bezier(.23,1,.32,1)`.
- Pulsación `tg-press`: escala 0.96, 120 ms. Cambios de estado 160 ms; paneles 180 ms.
- La hoja se acomoda según la velocidad del gesto (`sheetSnap.ts#pickSnap`).
- Con `prefers-reduced-motion` no hay desplazamientos: CSS en `index.css` y framer-motion vía `MotionConfig` en `App.tsx`. La hoja se agarra desde donde está en pantalla y resiste al pasar de los topes (`rubberband` en `sheetSnap.ts`).

## Maquetación

- Barra inferior en móvil (`md:hidden`, `h-14`); su hueco es `--tg-nav-space`.
- `dvh` y flex/grid; `env(safe-area-inset-*)`.
- Capas: hoja y controles `z-[600]`, buscador `z-[700]`, barra `z-[900]`.
- Anchos a comprobar: 320, 375, 430 y 768 px.

## Componentes

| Componente | Archivo | Notas |
|---|---|---|
| Hoja inferior | `map/BottomSheet.tsx` | `peek` (188 px), `half` (55 %), `full`; panel lateral en escritorio |
| Tarjeta de estación | `map/StationCard.tsx` | Logo, nombre, distancia, precio y etiqueta de nivel |
| Ficha en hoja | `map/StationDetail.tsx` | |
| Filtros | `map/FilterPanel.tsx` | Combustible y marcas |
| Pines y grupos | `map/mapIcons.ts` + `.tg-pin*`, `.tg-cluster*` | Logo + precio desde zoom 15; solo precio antes |
| Frescura | `DataFreshness.tsx` | Ámbar si `is_stale` |
| Navegación | `Navbar.tsx` | Móvil: Mapa · Lista · Recarga · Rutas · Yo (sin sesión, "Entrar") |

`mapIcons.ts` construye HTML como texto: interpola solo números formateados, iniciales y URLs del bundle, nunca texto de la API.

## Iconos

`react-icons` (`lu`, y `md` para el surtidor) es lo habitual en el mapa; `lucide-react` aparece en otras pantallas. En código nuevo usa `react-icons/lu`.

## Accesibilidad

Foco visible, objetivos de 44 px con puntero táctil, `aria-pressed` en lo seleccionable, iconos decorativos con `aria-hidden`. Objetivo: WCAG 2.2 AA; todo lo del mapa también en la lista.
