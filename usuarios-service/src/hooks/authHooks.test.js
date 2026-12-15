import { describe, it, expect, vi } from 'vitest';
import { verifyJwt, adminOnlyHook } from './authHooks.js';

describe('verifyJwt', () => {
  it('no bloquea la petición si jwtVerify resuelve correctamente', async () => {
    const request = { jwtVerify: vi.fn().mockResolvedValue(undefined), log: { error: vi.fn() } };
    const reply = { code: vi.fn().mockReturnThis(), send: vi.fn() };
    await verifyJwt(request, reply);
    expect(reply.code).not.toHaveBeenCalled();
  });

  it('devuelve 401 si jwtVerify lanza un error', async () => {
    const err = new Error('token inválido');
    const request = { jwtVerify: vi.fn().mockRejectedValue(err), log: { error: vi.fn() } };
    const reply = { code: vi.fn().mockReturnThis(), send: vi.fn() };
    await verifyJwt(request, reply);
    expect(request.log.error).toHaveBeenCalledWith(err);
    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({ error: 'Unauthorized' });
  });
});

describe('adminOnlyHook', () => {
  function build({ claim = { id: 7, is_admin: true }, row, allowed = ['admin@tankgo.dev'] } = {}) {
    const getAdminState = vi.fn().mockResolvedValue(row);
    const request = {
      user: claim,
      url: '/api/usuarios/admin/overview',
      log: { warn: vi.fn(), info: vi.fn() },
      server: { settings: { adminEmails: allowed }, services: { userService: { getAdminState } } },
    };
    const reply = { code: vi.fn().mockReturnThis(), send: vi.fn(), header: vi.fn().mockReturnThis() };
    return { request, reply, getAdminState };
  }

  it('deja pasar si la base de datos dice admin y el correo está en la lista', async () => {
    const { request, reply, getAdminState } = build({ row: { id: 7, email: 'Admin@tankgo.dev', is_admin: true } });
    await adminOnlyHook(request, reply);
    expect(getAdminState).toHaveBeenCalledWith(7);
    expect(reply.code).not.toHaveBeenCalled();
    expect(reply.header).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });

  it('ignora is_admin del token: si la base de datos ya no lo tiene, 403', async () => {
    const { request, reply } = build({ claim: { id: 7, is_admin: true }, row: { id: 7, email: 'admin@tankgo.dev', is_admin: false } });
    await adminOnlyHook(request, reply);
    expect(reply.code).toHaveBeenCalledWith(403);
  });

  it('403 si es admin en la base de datos pero su correo no está en ADMIN_EMAILS', async () => {
    const { request, reply } = build({ row: { id: 7, email: 'otro@x.com', is_admin: true } });
    await adminOnlyHook(request, reply);
    expect(reply.code).toHaveBeenCalledWith(403);
    expect(request.log.warn).toHaveBeenCalled();
  });

  it('403 con la lista vacía aunque la base de datos diga admin', async () => {
    const { request, reply } = build({ allowed: [], row: { id: 7, email: 'admin@tankgo.dev', is_admin: true } });
    await adminOnlyHook(request, reply);
    expect(reply.code).toHaveBeenCalledWith(403);
  });

  it('403 si el usuario ya no existe o no hay usuario en el token', async () => {
    const gone = build({ row: null });
    await adminOnlyHook(gone.request, gone.reply);
    expect(gone.reply.code).toHaveBeenCalledWith(403);

    const anon = build({ claim: null, row: null });
    await adminOnlyHook(anon.request, anon.reply);
    expect(anon.reply.code).toHaveBeenCalledWith(403);
    expect(anon.getAdminState).not.toHaveBeenCalled();
  });
});
