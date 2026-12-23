import { fetchWithCloudRunAuth } from "./cloudRunAuthFetch.js";
import { upstreamFailure } from "./upstreamErrors.js";
import { forwardUpstreamJson, publicCacheControl, PRICE_DATA_CACHE } from "./upstreamResponse.js";

// GET /api/gasolineras: reenvía el cuerpo y el status del upstream; un cuerpo no JSON no se reenvía.
export function registerGasolinerasListRoute(app, { gasolinerasService, timeoutMs }) {
  app.get("/api/gasolineras", async (c) => {
    try {
      const queryString = new URL(c.req.url).searchParams.toString();
      const url = `${gasolinerasService}/gasolineras${queryString ? "?" + queryString : ""}`;
      console.log(`🔄 Proxy gasolineras list: GET ${url}`);

      const response = await fetchWithCloudRunAuth(url, { timeoutMs });
      return forwardUpstreamJson(c, response, {
        invalidMessage: "Respuesta no válida del servicio de gasolineras",
        cacheControl: publicCacheControl(c, PRICE_DATA_CACHE),
      });
    } catch (error) {
      return upstreamFailure(c, error, "Error al obtener gasolineras");
    }
  });
}
