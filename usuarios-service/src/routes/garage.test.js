import { describe, it, expect, afterEach, vi } from 'vitest';
import Fastify from 'fastify';
import { garageRoutes } from './garage.js';
import { GarageRepository } from '../repositories/garageRepository.js';

vi.mock('../hooks/authHooks.js', () => ({
  verifyJwt: vi.fn(async (request) => {
    request.user = { id: 7 };
  }),
}));

const refuel = { fecha: '2026-12-20', combustible: 'g95', litros: 40, precio_litro: 1.459 };
let app;
afterEach(async () => { await app?.close(); });

async function buildApp(query) {
  app = Fastify({ logger: false });
  app.decorate('services', { garageRepository: new GarageRepository({ query }) });
  await app.register(garageRoutes, { prefix: '/api/usuarios' });
  await app.ready();
  return app;
}

describe('garageRoutes', () => {
  it('guarda un repostaje a nombre del usuario del token, no del cuerpo', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ id: 1, ...refuel }] });
    await buildApp(query);
    const res = await app.inject({ method: 'POST', url: '/api/usuarios/repostajes', payload: { ...refuel, user_id: 99 } });
    expect(res.statusCode).toBe(201);
    expect(query.mock.calls[0][1][0]).toBe(7);
  });

  it('rechaza importes y combustibles fuera de rango sin tocar la base', async () => {
    const query = vi.fn();
    await buildApp(query);
    for (const bad of [{ litros: 0 }, { precio_litro: 99 }, { combustible: 'x' }, { fecha: 'ayer' }]) {
      const res = await app.inject({ method: 'POST', url: '/api/usuarios/repostajes', payload: { ...refuel, ...bad } });
      expect(res.statusCode).toBe(400);
    }
    expect(query).not.toHaveBeenCalled();
  });

  it('solo borra repostajes propios', async () => {
    const query = vi.fn().mockResolvedValue({ rowCount: 0 });
    await buildApp(query);
    const res = await app.inject({ method: 'DELETE', url: '/api/usuarios/repostajes/5' });
    expect(res.statusCode).toBe(404);
    expect(query.mock.calls[0][1]).toEqual([5, 7]);
  });

  it('responde 503 si la migración no está aplicada', async () => {
    await buildApp(vi.fn().mockRejectedValue(Object.assign(new Error('no existe'), { code: '42P01' })));
    const res = await app.inject({ method: 'GET', url: '/api/usuarios/vehiculo' });
    expect(res.statusCode).toBe(503);
  });
});
