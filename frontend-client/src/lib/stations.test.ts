import { describe, it, expect } from "vitest";
import {
  computeTiers, tierOf, parsePrice, formatPrice, distanceKm, formatDistance,
  zoomForStationCount, usesClusterMarkers, initialsOf, priceOf,
} from "./stations";

describe("stations", () => {
  it("parsea precios con coma, punto o vacíos", () => {
    expect(parsePrice("1,459")).toBeCloseTo(1.459);
    expect(parsePrice("1.459")).toBeCloseTo(1.459);
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("0")).toBeNull();
    expect(parsePrice(undefined)).toBeNull();
    expect(formatPrice(1.459)).toBe("1,459");
    expect(formatPrice(null)).toBe("—");
  });

  it("lee el precio del combustible elegido", () => {
    const s = { "Precio Gasolina 95 E5": "1,500", "Precio Gasoleo A": "1,400" };
    expect(priceOf(s, "g95")).toBeCloseTo(1.5);
    expect(priceOf(s, "diesel")).toBeCloseTo(1.4);
    expect(priceOf(s, "g98")).toBeNull();
  });

  it("reparte los precios en terciles", () => {
    const tiers = computeTiers([1.4, 1.45, 1.5, 1.55, 1.6, 1.65]);
    expect(tiers).not.toBeNull();
    expect(tierOf(1.4, tiers)).toBe("cheap");
    expect(tierOf(1.65, tiers)).toBe("high");
    expect(tierOf(1.5, tiers)).toBe("mid");
    expect(tierOf(null, tiers)).toBe("mid");
  });

  it("sin suficientes precios no clasifica y con todos iguales no marca caras", () => {
    expect(computeTiers([1.5, 1.6])).toBeNull();
    expect(tierOf(1.5, null)).toBe("mid");
    const iguales = computeTiers([1.5, 1.5, 1.5, 1.5]);
    expect(tierOf(1.5, iguales)).toBe("cheap");
  });

  it("calcula y formatea distancias", () => {
    const madridBarcelona = distanceKm(40.4168, -3.7038, 41.3874, 2.1686);
    expect(madridBarcelona).toBeGreaterThan(500);
    expect(madridBarcelona).toBeLessThan(510);
    expect(formatDistance(0.45)).toBe("500 m");
    expect(formatDistance(3.26)).toBe("3,3 km");
    expect(formatDistance(42.4)).toBe("42 km");
  });

  it("adapta el zoom a la densidad de gasolineras", () => {
    expect(zoomForStationCount(15, 12)).toBe(15);
    expect(zoomForStationCount(15, 3)).toBe(14);
    expect(zoomForStationCount(15, 0)).toBe(14);
    expect(zoomForStationCount(14, 0)).toBe(14);
    expect(zoomForStationCount(13, 0)).toBe(14);
  });

  it("decide clusters o pines por lo que llega en la respuesta", () => {
    expect(usesClusterMarkers([{ type: "cluster" }], 14)).toBe(true);
    expect(usesClusterMarkers([{ type: "station" }], 13)).toBe(false);
    expect(usesClusterMarkers([], 13)).toBe(true);
    expect(usesClusterMarkers([], 14)).toBe(false);
  });

  it("saca iniciales seguras para el marcador", () => {
    expect(initialsOf("Repsol")).toBe("RE");
    expect(initialsOf('<img onerror=x>')).toBe("IM");
    expect(initialsOf("")).toBe("GS");
  });
});
