/** Última respuesta del mapa: el service worker no puede cachear un POST. */
const KEY = "tankgo.lastMarkers";

export function saveMarkers(markers: unknown[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), markers }));
  } catch {
    // Sin espacio o en modo privado: no hay copia sin conexión.
  }
}

export function readSavedMarkers<T>(): { at: number; markers: T[] } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return saved && Array.isArray(saved.markers) && typeof saved.at === "number" ? saved : null;
  } catch {
    return null;
  }
}
