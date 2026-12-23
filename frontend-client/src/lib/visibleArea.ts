export interface PixelRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface GeoBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** Alto de la hoja en reposo (peek), usado si aún no se ha medido la hoja. */
export const PEEK_PX = 188;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Parte del mapa que no queda tapada: en móvil, por encima del borde superior de la hoja;
 * en escritorio (panel lateral), a la derecha de su borde. `sheet` va en píxeles del contenedor.
 */
export function visibleRect(
  width: number,
  height: number,
  sheet: { top: number; right: number } | null,
  desktop: boolean,
): PixelRect {
  if (desktop) {
    return { left: clamp(sheet?.right ?? 0, 0, width), top: 0, right: width, bottom: height };
  }
  const top = clamp(sheet?.top ?? height - PEEK_PX, 0, height);
  return { left: 0, top: 0, right: width, bottom: top };
}

/** Un punto geográfico está dentro de los límites (la latitud y la longitud son monótonas en el mapa). */
export function isInsideBounds(bounds: GeoBounds, lat: number, lng: number): boolean {
  return lat >= bounds.south && lat <= bounds.north && lng >= bounds.west && lng <= bounds.east;
}
