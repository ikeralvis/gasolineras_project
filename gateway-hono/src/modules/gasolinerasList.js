import { fetchWithCloudRunAuth } from "./cloudRunAuthFetch.js";
import { upstreamFailure } from "./upstreamErrors.js";

// GET /api/gasolineras: reenvía el status del upstream; un cuerpo no JSON no se convierte en 200.
export function registerGasolinerasListRoute(app, { gasolinerasService, timeoutMs }) {
  app.get("/api/gasolineras", async (c) => {
    try {
      const queryString = new URL(c.req.url).searchParams.toString();
      const url = `${gasolinerasService}/gasolineras${queryString ? "?" + queryString : ""}`;
      console.log(`🔄 Proxy gasolineras list: GET ${url}`);

      const response = await fetchWithCloudRunAuth(url, { timeoutMs });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        console.error(`Respuesta no JSON de gasolineras (HTTP ${response.status})`);
        return c.json(
          { error: "Respuesta no válida del servicio de gasolineras" },
          response.ok ? 502 : response.status,
        );
      }
      return c.json(data, response.status);
    } catch (error) {
      return upstreamFailure(c, error, "Error al obtener gasolineras");
    }
  });
}
