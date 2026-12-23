import { lazy, type ComponentType } from "react";

const RELOAD_FLAG = "chunk-reload-once";

// Tras un deploy, el HTML en caché apunta a chunks que ya no existen: se recarga una vez.
// Si vuelve a fallar tras recargar, el error sube a ChunkErrorBoundary.
export function lazyWithRetry(load: () => Promise<{ default: ComponentType<any> }>) {
  return lazy(async () => {
    try {
      const mod = await load();
      sessionStorage.removeItem(RELOAD_FLAG);
      return mod;
    } catch (error) {
      if (sessionStorage.getItem(RELOAD_FLAG) === "1") throw error;
      sessionStorage.setItem(RELOAD_FLAG, "1");
      window.location.reload();
      return new Promise<never>(() => {}); // no resuelve: la página se está recargando
    }
  });
}
