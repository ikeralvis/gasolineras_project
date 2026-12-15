import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'es' } }),
}));
vi.mock('../api/http', () => ({ apiFetch: vi.fn() }));

import { apiFetch } from '../api/http';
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
  beforeEach(() => vi.clearAllMocks());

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
