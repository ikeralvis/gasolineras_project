import { useSyncExternalStore } from "react";

const KEY = "tg_compare";
export const MAX_COMPARE = 3;
const listeners = new Set<() => void>();

const read = () => localStorage.getItem(KEY) ?? "";
const parse = (raw: string) => raw.split(",").filter(Boolean).slice(0, MAX_COMPARE);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Gasolineras elegidas para comparar, guardadas en este dispositivo. */
export function useCompare() {
  const ids = parse(useSyncExternalStore(subscribe, read, () => ""));
  const save = (next: string[]) => {
    localStorage.setItem(KEY, next.join(","));
    listeners.forEach((l) => l());
  };
  return {
    ids,
    has: (id: string) => ids.includes(id),
    full: ids.length >= MAX_COMPARE,
    toggle: (id: string) => save(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(0, MAX_COMPARE)),
    remove: (id: string) => save(ids.filter((x) => x !== id)),
  };
}
