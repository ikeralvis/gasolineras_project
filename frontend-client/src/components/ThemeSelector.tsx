import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuMonitor, LuMoon, LuSun } from 'react-icons/lu';
import { getThemePreference, setThemePreference, type ThemePreference } from '../theme/theme';

const OPTIONS = [
  { value: 'system' as ThemePreference, Icon: LuMonitor },
  { value: 'light' as ThemePreference, Icon: LuSun },
  { value: 'dark' as ThemePreference, Icon: LuMoon },
];

/** `compact` (solo iconos) para la barra de escritorio; el resto lleva texto y ocupa el ancho. */
export default function ThemeSelector({ compact = false }: Readonly<{ compact?: boolean }>) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<ThemePreference>(getThemePreference);

  return (
    <div
      role="group"
      aria-label={t('theme.label')}
      className={compact ? 'inline-flex gap-0.5 rounded-full bg-surface-3 p-1' : 'grid w-full grid-cols-3 gap-1 rounded-2xl bg-surface-3 p-1'}
    >
      {OPTIONS.map(({ value, Icon }) => {
        const label = t(`theme.${value}`);
        const active = current === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => { setThemePreference(value); setCurrent(value); }}
            aria-pressed={active}
            aria-label={label}
            title={compact ? label : undefined}
            className={`tg-press flex items-center justify-center gap-1.5 text-[13px] font-semibold ${
              compact ? 'h-8 w-8 rounded-full' : 'min-h-11 rounded-xl px-2'
            } ${active ? 'bg-surface text-(--color-primary) shadow-sm' : 'text-fg-muted'}`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${compact ? '' : 'max-[359px]:hidden'}`} aria-hidden="true" />
            {!compact && <span className="truncate">{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
