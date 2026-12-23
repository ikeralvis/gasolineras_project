// Respuesta genérica para fallos de un servicio aguas arriba. El detalle queda en el log del servidor.
export function upstreamFailure(c, error, message) {
  const timedOut = error?.name === "TimeoutError";
  console.error(`${message}${timedOut ? " (timeout)" : ""}:`, error);
  if (timedOut) {
    return c.json({ error: "El servicio no respondió a tiempo" }, 504);
  }
  return c.json({ error: message }, 503);
}
