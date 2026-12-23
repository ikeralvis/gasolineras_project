import { describe, it, expect } from "vitest";
import { PEEK_PX, isInsideBounds, visibleRect } from "./visibleArea";

describe("visibleRect", () => {
  it("en móvil recorta por encima del borde superior de la hoja", () => {
    expect(visibleRect(400, 800, { top: 500, right: 400 }, false)).toEqual({ left: 0, top: 0, right: 400, bottom: 500 });
  });

  it("sin hoja medida usa la altura de reposo", () => {
    expect(visibleRect(400, 800, null, false).bottom).toBe(800 - PEEK_PX);
  });

  it("en escritorio deja fuera el panel lateral", () => {
    expect(visibleRect(1200, 900, { top: 16, right: 432 }, true)).toEqual({ left: 432, top: 0, right: 1200, bottom: 900 });
  });

  it("nunca sale del contenedor", () => {
    expect(visibleRect(400, 800, { top: -50, right: 400 }, false).bottom).toBe(0);
    expect(visibleRect(400, 800, { top: 900, right: 400 }, false).bottom).toBe(800);
  });
});

describe("isInsideBounds", () => {
  const b = { south: 40, west: -4, north: 41, east: -3 };
  it("incluye el interior y los bordes", () => {
    expect(isInsideBounds(b, 40.5, -3.5)).toBe(true);
    expect(isInsideBounds(b, 41, -3)).toBe(true);
  });
  it("excluye lo que queda fuera", () => {
    expect(isInsideBounds(b, 41.01, -3.5)).toBe(false);
    expect(isInsideBounds(b, 40.5, -4.5)).toBe(false);
  });
});
