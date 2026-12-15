import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { date?: string }) => `${key}|${opts?.date ?? ''}`,
    i18n: { language: 'es' },
  }),
}));
vi.mock('../api/gasolineras', () => ({ getSnapshotStatus: vi.fn() }));

import { getSnapshotStatus } from '../api/gasolineras';
import DataFreshness, { formatCaptureDate } from './DataFreshness';

describe('DataFreshness', () => {
  beforeEach(() => vi.clearAllMocks());

  it('muestra la fecha de captura en hora de Madrid', async () => {
    vi.mocked(getSnapshotStatus).mockResolvedValue({ last_sync_at: '2026-12-15T10:21:00Z', age_hours: 2, is_stale: false });
    render(<DataFreshness />);
    expect(await screen.findByText(/dataFreshness\.updated\|15 dic.*11:21/)).toBeTruthy();
  });

  it('avisa cuando los datos están caducados', async () => {
    vi.mocked(getSnapshotStatus).mockResolvedValue({ last_sync_at: '2026-12-02T23:29:00Z', age_hours: 300, is_stale: true });
    render(<DataFreshness />);
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByText(/dataFreshness\.stale/)).toBeTruthy();
  });

  it('no muestra nada si el servidor no responde', async () => {
    vi.mocked(getSnapshotStatus).mockResolvedValue(null);
    const { container } = render(<DataFreshness />);
    await Promise.resolve();
    expect(container.textContent).toBe('');
  });

  it('formatea en Europe/Madrid aunque el navegador esté en otra zona', () => {
    expect(formatCaptureDate('2026-07-01T22:30:00Z', 'es')).toMatch(/2 jul.*00:30/);
  });
});
