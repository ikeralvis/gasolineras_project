// Preferencia de tema: 'system' sigue a prefers-color-scheme. La regla también está en el script
// inline de index.html (antes del primer pintado); si cambia, cambiar ambos.
export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tankgo.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const PREFERENCES: readonly string[] = ['system', 'light', 'dark'];
const THEME_COLOR: Record<ResolvedTheme, string> = { light: '#eef2ff', dark: '#0b1020' };

export function readThemePreference(storage: Pick<Storage, 'getItem'> | null): ThemePreference {
  let value: string | null = null;
  try {
    value = storage?.getItem(THEME_STORAGE_KEY) ?? null;
  } catch {
    value = null; // almacenamiento bloqueado (modo privado): cae a 'system'
  }
  return value && PREFERENCES.includes(value) ? (value as ThemePreference) : 'system';
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light';
  return preference;
}

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

function applyTheme(): void {
  const theme = resolveTheme(readThemePreference(localStorage), systemPrefersDark());
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

export function getThemePreference(): ThemePreference {
  return readThemePreference(localStorage);
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // sin persistencia: el tema se aplica igualmente en esta visita
  }
  applyTheme();
}

/** Aplica el tema guardado y sigue los cambios del sistema. Llamar una vez al arrancar. */
export function initTheme(): void {
  applyTheme();
  if (typeof window.matchMedia === 'function') {
    window.matchMedia(DARK_QUERY).addEventListener('change', applyTheme);
  }
}
