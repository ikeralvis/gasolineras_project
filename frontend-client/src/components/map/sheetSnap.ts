export type SheetSnap = "peek" | "half" | "full";

export const SNAP_ORDER: SheetSnap[] = ["peek", "half", "full"];

/** Altura visible (px) de cada posición según la altura total disponible del panel. */
export function snapHeights(total: number): Record<SheetSnap, number> {
  const peek = Math.min(188, total);
  const half = Math.max(peek, Math.round(total * 0.55));
  return { peek, half, full: Math.max(half, total) };
}

/**
 * Elige a qué posición se acomoda la hoja al soltar: proyecta la posición actual con la
 * velocidad (px/ms, positiva hacia arriba) y se queda con la más cercana. Un gesto
 * rápido llega más lejos que uno lento, como en las hojas nativas.
 */
export function pickSnap(visible: number, velocityUp: number, heights: Record<SheetSnap, number>): SheetSnap {
  const projected = visible + velocityUp * 160;
  let best: SheetSnap = "peek";
  let bestDistance = Infinity;
  for (const snap of SNAP_ORDER) {
    const distance = Math.abs(heights[snap] - projected);
    if (distance < bestDistance) {
      best = snap;
      bestDistance = distance;
    }
  }
  return best;
}
