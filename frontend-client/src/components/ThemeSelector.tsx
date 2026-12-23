import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { LuMonitor, LuMoon, LuSun } from 'react-icons/lu';
import { getThemePreference, setThemePreference, type ThemePreference } from '../theme/theme';

const OPTIONS: { value: ThemePreference; icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }> }[] = [
  { value: 'system', icon: LuMonitor },
  { value: 'light', icon: LuSun },
  { value: 'dark', icon: LuMoon },
];

export default function ThemeSelector() {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<ThemePreference>(getThemePreference);

  const choose = (next: ThemePreference) => {
    setThemePreference(next);
    setCurrent(next);
  };

  return (
    <div
      role="group"
      aria-label={t('theme.label')}
      className="inline-flex items-center gap-0.5 rounded-full bg-surface/75 p-1 ring-1 ring-(--color-border)"
    >
      {OPTIONS.map(({ value, icon: Icon }) => {
        const label = t(`theme.${value}`);
        const active = current === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => choose(value)}
            aria-pressed={active}
            aria-label={label}
            title={label}
            className={`grid h-8 w-8 place-items-center rounded-full transition ${
              active ? 'bg-(--color-primary) text-white' : 'text-(--color-text-muted) hover:bg-surface-3'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden={true} />
          </button>
        );
      })}
    </div>
  );
}
