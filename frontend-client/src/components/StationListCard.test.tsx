import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import StationListCard from "./StationListCard";
import type { StationCardData } from "./map/StationCard";

vi.mock("./FavoritoButton", () => ({
  default: ({ ideess }: { ideess: string }) => <button type="button">Favorito {ideess}</button>,
}));

const data: StationCardData = {
  id: "123",
  name: "Repsol",
  place: "Madrid, Madrid",
  price: 1.459,
  tier: "cheap",
  distanceKm: 2.4,
  cheapest: false,
  member: "none",
};

describe("StationListCard", () => {
  it("abre el detalle desde toda la tarjeta y deja el favorito fuera del enlace", () => {
    render(
      <MemoryRouter>
        <StationListCard data={data} />
      </MemoryRouter>
    );

    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/gasolinera/123");

    const favorite = screen.getByRole("button", { name: "Favorito 123" });
    expect(link.contains(favorite)).toBe(false);
    expect(screen.queryByRole("button", { name: /ver detalles/i })).toBeNull();
  });
});
