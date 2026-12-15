import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'es' } }),
}));
vi.mock('../api/http', () => ({ apiFetch: vi.fn() }));

vi.mock('../api/gasolineras', () => ({ getSnapshotStatus: vi.fn(), getPredictionStatus: vi.fn() }));

import { apiFetch } from '../api/http';
import { getPredictionStatus, getSnapshotStatus } from '../api/gasolineras';
import Admin from './Admin';

const overview = {
  totals: { users_total: 12, users_7d: 3, users_30d: 8, users_google: 5, admins: 1, favorites: 20, brand_prefs: 9, partners: 2 },
  signups: [{ day: '2026-12-14', count: 2 }],
  brands: [{ marca: 'repsol', users: 4, partners: 1 }],
  recent: [{ id: 1, nombre: 'Ana', email: 'ana@test.com', is_admin: false, created_at: '2026-12-14T10:00:00Z' }],
};

function renderAdmin() {
  return render(<MemoryRouter><Admin /></MemoryRouter>);
}

describe('Admin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSnapshotStatus).mockResolvedValue({ total: 11546, last_sync_at: '2026-12-15T04:00:00Z', age_hours: 3, is_stale: false });
    vi.mocked(getPredictionStatus).mockResolvedValue({ run_date: '2026-12-10', updated_at: '2026-12-10T05:00:00Z', age_days: 5, is_stale: true, rows: 800, stations: 120 });
  });

  it('indica si la descarga y la predicción están al día', async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify(overview), { status: 200 }));
    renderAdmin();
    expect(await screen.findByText('admin.data.ok')).toBeTruthy();
    expect(screen.getByText('admin.data.stale')).toBeTruthy();
  });

  it('avisa de que no se pudo consultar un estado sin romper el panel', async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify(overview), { status: 200 }));
    vi.mocked(getPredictionStatus).mockResolvedValue(null);
    renderAdmin();
    expect(await screen.findByText('admin.data.unknown')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
  });

  it('muestra el resumen que devuelve el servidor', async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify(overview), { status: 200 }));
    renderAdmin();
    expect(await screen.findByText('12')).toBeTruthy();
    expect(screen.getByText('ana@test.com')).toBeTruthy();
    expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe('/api/usuarios/admin/overview');
  });

  it('no enseña nada si el servidor responde 403', async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response('{}', { status: 403 }));
    renderAdmin();
    expect(await screen.findByText('admin.denied')).toBeTruthy();
    expect(screen.queryByText('admin.kpi.users')).toBeNull();
  });
});
