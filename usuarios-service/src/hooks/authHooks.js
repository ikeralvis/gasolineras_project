// src/hooks/authHooks.js

/**
 * Hook de autenticación con JWT (para rutas protegidas).
 * Se usa en onRequest o preHandler.
 */
export async function verifyJwt(request, reply) {
  try {
    await request.jwtVerify();
  } catch (err) {
    request.log.error(err);
    return reply.code(401).send({ error: 'Unauthorized' });
  }
}

/**
 * Hook para restringir acceso a administradores. Debe usarse tras verifyJwt.
 *
 * El permiso no sale del token: se lee de la columna users.is_admin en cada petición, así que
 * un admin degradado pierde el acceso al instante y un token manipulado no sirve de nada.
 */
export async function adminOnlyHook(request, reply) {
  reply.header('Cache-Control', 'no-store');
  const userId = request.user?.id;
  const deny = (reason) => {
    request.log.warn({ audit: 'admin_denied', reason, userId: userId ?? null, path: request.url });
    return reply.code(403).send({ error: 'Forbidden: Admin access required' });
  };

  if (!userId) return deny('sin_usuario');

  const current = await request.server.services.userService.getAdminState(userId);
  if (current?.is_admin !== true) return deny('no_admin');

  request.log.info({ audit: 'admin_access', userId, path: request.url });
}
