import { describe, expect, it } from 'vitest';
import { readThemePreference, resolveTheme, THEME_STORAGE_KEY } from './theme';

describe('preferencia de tema', () => {
  const storageWith = (value: string | null) => ({ getItem: () => value });

  it('lee la preferencia guardada y cae a "system" si falta o no es válida', () => {
    expect(readThemePreference(storageWith('dark'))).toBe('dark');
    expect(readThemePreference(storageWith('light'))).toBe('light');
    expect(readThemePreference(storageWith(null))).toBe('system');
    expect(readThemePreference(storageWith('purple'))).toBe('system');
    expect(readThemePreference(null)).toBe('system');
    expect(readThemePreference({ getItem: () => { throw new Error('denied'); } })).toBe('system');
    expect(THEME_STORAGE_KEY).toBe('tankgo.theme');
  });

  it('resuelve "system" con el sistema y respeta la elección explícita', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});
