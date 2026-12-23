import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSnapshotStatus, type SnapshotStatus } from '../api/gasolineras';

export function formatCaptureDate(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(new Date(iso));
}

/** Texto discreto con la fecha de captura de los precios; avisa si son antiguos. */
export default function DataFreshness({ className = '' }: { className?: string }) {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<SnapshotStatus | null>(null);

  useEffect(() => {
    let active = true;
    getSnapshotStatus()
      .then((s) => {
        if (active) setStatus(s);
      })
      .catch(() => {
        if (active) setStatus(null);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!status?.last_sync_at) return null;

  const date = formatCaptureDate(status.last_sync_at, i18n.language);
  return (
    <p
      className={`text-xs ${status.is_stale ? 'text-amber-700' : 'text-fg-muted'} ${className}`}
      role={status.is_stale ? 'status' : undefined}
    >
      {t(status.is_stale ? 'dataFreshness.stale' : 'dataFreshness.updated', { date })}
    </p>
  );
}
