import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const hoisted = vi.hoisted(() => ({
  zoom: 14,
  handlers: {} as Record<string, () => void>,
  fakeMap: {} as Record<string, unknown>,
}));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  TileLayer: () => null,
  Marker: () => <div data-testid="marker" />,
  useMap: () => hoisted.fakeMap,
  useMapEvents: (handlers: Record<string, () => void>) => {
    hoisted.handlers = handlers;
    return null;
  },
}));

vi.mock("../api/gasolineras", () => ({ fetchGasMarkers: vi.fn() }));
vi.mock("../components/MapSearchBox", () => ({ default: () => null }));
vi.mock("../components/DataFreshness", () => ({ default: () => null }));
vi.mock("../components/map/FilterPanel", () => ({ default: () => null }));
vi.mock("../components/map/StationCard", () => ({ default: () => null }));
vi.mock("../components/map/StationDetail", () => ({ default: () => null, StationDetailHeader: () => null }));
vi.mock("../hooks/useBrandPreferences", () => ({
  useBrandPreferences: () => ({ marcas: [], esMarcaFavorita: () => false, getSocio: () => false }),
}));

import { fetchGasMarkers } from "../api/gasolineras";
import MapaGasolineras from "./MapaGasolineras";

const cluster = { type: "cluster" as const, latitude: 40.4, longitude: -3.7, count: 5, min_precio_95_e5: "1,459" };

describe("MapaGasolineras: modo del mapa y fallo de carga", () => {
  beforeAll(() => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  beforeEach(() => {
    hoisted.zoom = 14;
    hoisted.fakeMap = {
      getZoom: () => hoisted.zoom,
      getBounds: () => ({
        getNorthEast: () => ({ lat: 41, lng: -3 }),
        getSouthWest: () => ({ lat: 40, lng: -4 }),
      }),
      whenReady: (cb: () => void) => cb(),
      invalidateSize: () => {},
      setZoom: () => {},
      fitBounds: () => {},
      flyTo: () => {},
      project: () => ({ add: () => ({}) }),
      on: () => {},
      off: () => {},
      getContainer: () => document.createElement("div"),
      getSize: () => ({ x: 400, y: 800 }),
      containerPointToLatLng: () => ({ lat: 40.5, lng: -3.5 }),
      unproject: () => ({}),
    };
  });

  it("dibuja clusters si la respuesta los trae aunque el zoom sea 13", async () => {
    hoisted.zoom = 13;
    vi.mocked(fetchGasMarkers).mockResolvedValueOnce([cluster]);

    render(<MemoryRouter><MapaGasolineras /></MemoryRouter>);

    await waitFor(() => expect(screen.getAllByTestId("marker")).toHaveLength(1));
    expect(screen.queryByText("explore.stationsHere")).toBeNull();
  });

  it("ante un fallo conserva los marcadores anteriores y ofrece reintentar", async () => {
    vi.mocked(fetchGasMarkers)
      .mockResolvedValueOnce([cluster])
      .mockRejectedValueOnce(new Error("Gas markers request failed: 500"))
      .mockResolvedValueOnce([]);

    render(<MemoryRouter><MapaGasolineras /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByTestId("marker")).toHaveLength(1));

    hoisted.handlers.moveend();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("explore.loadError");
    expect(screen.getAllByTestId("marker")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "explore.retry" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(fetchGasMarkers).toHaveBeenCalledTimes(3);
  });

  it("no toca el zoom mientras el mapa aún no ha llegado a tu ubicación", async () => {
    vi.mocked(localStorage.getItem).mockImplementation((key) => (key === "gas_last_location" ? "[43.262,-2.935]" : null));
    hoisted.zoom = 5;
    const setZoom = vi.fn();
    hoisted.fakeMap.setZoom = setZoom;
    vi.mocked(fetchGasMarkers).mockResolvedValueOnce([cluster]);

    render(<MemoryRouter><MapaGasolineras /></MemoryRouter>);

    await waitFor(() => expect(screen.getAllByTestId("marker").length).toBeGreaterThanOrEqual(2));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(setZoom).not.toHaveBeenCalled();
  });

  it("ofrece ampliar la zona cuando no hay gasolineras", async () => {
    const setZoom = vi.fn();
    hoisted.fakeMap.setZoom = setZoom;
    vi.mocked(fetchGasMarkers).mockResolvedValueOnce([]);

    render(<MemoryRouter><MapaGasolineras /></MemoryRouter>);
    fireEvent.click(await screen.findByText("explore.widenArea"));

    await waitFor(() => expect(setZoom).toHaveBeenCalledWith(13));
  });
});
