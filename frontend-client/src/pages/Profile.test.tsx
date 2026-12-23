import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Profile from "./Profile";

vi.mock("react-i18next", () => {
  const t = (k: string) => k;
  return { useTranslation: () => ({ t, i18n: { language: "es" } }) };
});
vi.mock("../contexts/AuthContext", () => {
  const auth = { isAuthenticated: true, logout: vi.fn(), refreshUser: vi.fn() };
  return { useAuth: () => auth };
});
vi.mock("../api/http", () => ({
  apiFetch: vi.fn(async () => ({ ok: true, json: async () => ({ nombre: "Ana", email: "a@b.c", modelo_coche: "", combustible_favorito: "Precio Gasolina 95 E5" }) })),
}));
vi.mock("../api/garage", () => ({
  GarageUnavailableError: class extends Error {},
  getVehiculo: vi.fn(async () => ({ deposito_litros: 60, consumo_l100: 5.5 })),
  saveVehiculo: vi.fn(async () => ({})),
}));
vi.mock("../hooks/useRepostajes", () => ({ useRepostajes: () => ({ estado: "ready", repostajes: [], anadir: vi.fn(), borrar: vi.fn() }) }));

describe("Profile · vehículo", () => {
  it("al guardar el coche no anuncia que se ha guardado el combustible", async () => {
    render(<MemoryRouter initialEntries={["/profile?s=vehiculo"]}><Profile /></MemoryRouter>);
    fireEvent.change(await screen.findByLabelText("profile.vehicleModel"), { target: { value: "Renault" } });
    await screen.findByLabelText("profile.garage.tank");
    fireEvent.click(screen.getByRole("button", { name: "profile.garage.saveData" }));
    await waitFor(() => expect(screen.queryByText("profile.garage.saved")).not.toBeNull());
    expect(screen.queryByText("profile.updateSuccess")).toBeNull();
  });
});
