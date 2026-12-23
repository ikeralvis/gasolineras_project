import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const hoisted = vi.hoisted(() => ({ apiFetch: vi.fn() }));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../api/http", () => ({ apiFetch: hoisted.apiFetch, API_BASE_URL: "" }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ user: null, isAuthenticated: false }) }));
vi.mock("../contexts/LocationContext", () => ({
  useLocationContext: () => ({ location: { lat: 40.4, lon: -3.7 } }),
}));
vi.mock("../hooks/useBrandPreferences", () => ({
  useBrandPreferences: () => ({ marcas: [], esMarcaFavorita: () => false, getSocio: () => false }),
}));
vi.mock("../components/DataFreshness", () => ({ default: () => null }));
vi.mock("../components/StationList", () => ({
  default: ({ cards }: { cards: { id: string; name: string }[] }) => (
    <ul>{cards.map((c) => <li key={c.id}>{c.name}</li>)}</ul>
  ),
}));
vi.mock("../components/StationListCard", () => ({ default: () => null }));

import Gasolineras from "./Gasolineras";

const estacion = (id: string, rotulo: string, provincia: string, g95: string) => ({
  IDEESS: id,
  Rotulo: rotulo,
  Provincia: provincia,
  Municipio: provincia,
  Direccion: "Calle 1",
  Latitud: "40.4",
  Longitud: "-3.7",
  "Precio Gasolina 95 E5": g95,
  "Precio Gasoleo A": "1,389",
});

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Gasolineras />
    </MemoryRouter>
  );
}

const requestedUrls = () => hoisted.apiFetch.mock.calls.map((c) => String(c[0]));

describe("Gasolineras: orden y combustible en el servidor", () => {
  beforeEach(() => {
    sessionStorage.clear();
    hoisted.apiFetch.mockReset();
    hoisted.apiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ gasolineras: [estacion("1", "Repsol", "Madrid", "1,459")] }),
    });
  });

  it("pide el orden por precio y el combustible al servidor, sin reordenar la respuesta", async () => {
    renderAt("/gasolineras");

    await waitFor(() => expect(screen.getByText("Repsol")).toBeTruthy());
    const url = requestedUrls().find((u) => u.includes("/api/gasolineras/cerca"));
    expect(url).toBeDefined();
    expect(url).toContain("orden=precio");
    expect(url).toContain("fuel=g95");
    expect(url).toContain("km=50");
    expect(url).toContain("limit=100");
  });
});

describe("Gasolineras: filtros desde la URL", () => {
  beforeEach(() => {
    sessionStorage.clear();
    hoisted.apiFetch.mockReset();
    hoisted.apiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        gasolineras: [
          estacion("1", "Repsol", "Madrid", "1,459"),
          estacion("2", "Shell", "Madrid", "1,469"),
          estacion("3", "Repsol", "Toledo", "1,449"),
        ],
      }),
    });
  });

  it("restaura combustible, orden, radio, marca y provincia desde la URL", async () => {
    // El servidor ya devuelve filtrado: el navegador no vuelve a recortar.
    hoisted.apiFetch.mockResolvedValue({ ok: true, json: async () => ({ gasolineras: [estacion("1", "Repsol", "Madrid", "1,459")] }) });
    renderAt("/gasolineras?fuel=diesel&sort=distance&km=20&brand=Repsol&provincia=Madrid");

    await waitFor(() => expect(screen.getByText("Repsol")).toBeTruthy());
    const url = requestedUrls().find((u) => u.includes("/api/gasolineras/cerca")) ?? "";
    expect(url).toContain("fuel=diesel");
    expect(url).toContain("orden=distancia");
    expect(url).toContain("km=20");
    // Marca y provincia las filtra el servidor: van en la petición.
    expect(url).toContain("marcas=repsol");
    expect(url).toContain("provincia=Madrid");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Diésel")).toBeTruthy();
  });

  it("ignora valores inválidos en la URL y usa los valores por defecto", async () => {
    renderAt("/gasolineras?fuel=zzz&sort=foo&km=999&brand=NoExiste");

    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(3));
    const url = requestedUrls().find((u) => u.includes("/api/gasolineras/cerca")) ?? "";
    expect(url).toContain("fuel=g95");
    expect(url).toContain("orden=precio");
    expect(url).toContain("km=50");
  });
});
