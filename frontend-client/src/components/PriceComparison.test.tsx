import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../api/comparison", () => ({ fetchPriceComparison: vi.fn() }));

import { fetchPriceComparison } from "../api/comparison";
import PriceComparison from "./PriceComparison";

const base = { fuel: "g95", radio_km: 5, muestra: 24, precio: 1.5, mediana: 1.52, minimo: 1.45, diferencia_mediana: -0.02 };

describe("PriceComparison", () => {
  beforeEach(() => vi.mocked(fetchPriceComparison).mockReset());

  it("muestra puesto y diferencia en palabras", async () => {
    vi.mocked(fetchPriceComparison).mockResolvedValueOnce({ ...base, puesto: 3 });
    render(<PriceComparison ideess="1" fuel="g95" />);
    await waitFor(() => expect(screen.getByText("comparison.rank")).toBeTruthy());
    expect(screen.getByText("comparison.belowMedian")).toBeTruthy();
  });

  it("avisa de muestra insuficiente si el puesto es null", async () => {
    vi.mocked(fetchPriceComparison).mockResolvedValueOnce({ ...base, puesto: null, muestra: 1, diferencia_mediana: null });
    render(<PriceComparison ideess="1" fuel="g95" />);
    await waitFor(() => expect(screen.getByText("comparison.tooFew")).toBeTruthy());
  });

  it("no pinta nada si la API no responde", async () => {
    vi.mocked(fetchPriceComparison).mockResolvedValueOnce(null);
    const { container } = render(<PriceComparison ideess="1" fuel="g95" />);
    await waitFor(() => expect(fetchPriceComparison).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});
