import { verifyJwt } from '../hooks/authHooks.js';

const UNDEFINED_TABLE = '42P01';
const price = { type: 'number', minimum: 0.3, maximum: 5 };

const vehicleBody = {
  type: 'object',
  additionalProperties: false,
  properties: {
    deposito_litros: { type: ['number', 'null'], minimum: 5, maximum: 200 },
    consumo_l100: { type: ['number', 'null'], minimum: 1, maximum: 40 },
  },
};

const refuelBody = {
  type: 'object',
  additionalProperties: false,
  required: ['fecha', 'combustible', 'litros', 'precio_litro'],
  properties: {
    fecha: { type: 'string', format: 'date' },
    combustible: { type: 'string', enum: ['g95', 'g98', 'diesel', 'dieselPlus'] },
    litros: { type: 'number', exclusiveMinimum: 0, maximum: 500 },
    precio_litro: price,
    km: { type: ['integer', 'null'], minimum: 0, maximum: 3000000 },
    lleno: { type: 'boolean' },
    ideess: { type: ['string', 'null'], maxLength: 50 },
    estacion: { type: ['string', 'null'], maxLength: 120 },
    mediana_zona: { ...price, type: ['number', 'null'] },
  },
};

export async function garageRoutes(fastify) {
  const garage = fastify.services.garageRepository;
  const base = (summary, extra = {}) => ({
    schema: { tags: ['Vehiculo'], summary, security: [{ BearerAuth: [] }], ...extra },
    onRequest: [verifyJwt],
  });

  // Sin la migración 002 las tablas no existen: 503 claro en lugar de un 500.
  fastify.setErrorHandler((error, request, reply) => {
    if (error?.code !== UNDEFINED_TABLE) throw error;
    request.log.error('Falta aplicar migrations/002_perfil_repostajes.sql');
    return reply.code(503).send({ error: 'Función todavía no disponible' });
  });

  fastify.get('/vehiculo', base('Datos del vehículo'), async (request) => garage.getVehicle(request.user.id));

  fastify.put('/vehiculo', base('Guardar datos del vehículo', { body: vehicleBody }),
    async (request) => garage.saveVehicle(request.user.id, request.body));

  fastify.get('/repostajes', base('Listar repostajes'), async (request) => garage.listRefuels(request.user.id));

  fastify.post('/repostajes', base('Registrar un repostaje', { body: refuelBody }), async (request, reply) =>
    reply.code(201).send(await garage.addRefuel(request.user.id, request.body)));

  fastify.delete('/repostajes/:id', base('Borrar un repostaje', {
    params: { type: 'object', required: ['id'], properties: { id: { type: 'integer', minimum: 1, maximum: 2147483647 } } },
  }), async (request, reply) => {
    const removed = await garage.deleteRefuel(request.user.id, request.params.id);
    if (!removed) return reply.code(404).send({ error: 'Repostaje no encontrado' });
    return reply.code(204).send();
  });
}
