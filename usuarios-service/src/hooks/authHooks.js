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
 * El permiso no sale del token: se lee de la base de datos en cada petición (así un admin
 * degradado pierde el acceso al instante) y además el correo tiene que estar en ADMIN_EMAILS,
 * que vive fuera de la base de datos. Hacen falta las dos cosas.
 */
export async function adminOnlyHook(request, reply) {
  reply.header('Cache-Control', 'no-store');
  const userId = request.user?.id;
  const deny = (reason) => {
    request.log.warn({ audit: 'admin_denied', reason, userId: userId ?? null, path: request.url });
    return reply.code(403).send({ error: 'Forbidden: Admin access required' });
  };

  if (!userId) return deny('sin_usuario');

  const allowed = request.server.settings?.adminEmails ?? [];
  const current = await request.server.services.userService.getAdminState(userId);
  if (current?.is_admin !== true) return deny('no_admin');
  if (!allowed.includes(String(current.email).toLowerCase())) return deny('fuera_de_lista');

  request.log.info({ audit: 'admin_access', userId, path: request.url });
}
