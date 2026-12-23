import { describe, it, expect } from "vitest";
import { pickSnap, rubberband, snapHeights } from "./sheetSnap";

describe("sheetSnap", () => {
  const h = snapHeights(600);

  it("calcula alturas coherentes y acotadas", () => {
    expect(h.peek).toBe(188);
    expect(h.half).toBe(330);
    expect(h.full).toBe(600);
    expect(snapHeights(120)).toEqual({ peek: 120, half: 120, full: 120 });
  });

  it("se acomoda a la posición más cercana si se suelta quieta", () => {
    expect(pickSnap(200, 0, h)).toBe("peek");
    expect(pickSnap(320, 0, h)).toBe("half");
    expect(pickSnap(560, 0, h)).toBe("full");
  });

  it("un gesto rápido llega a la siguiente posición", () => {
    expect(pickSnap(200, 1.2, h)).toBe("half");
    expect(pickSnap(330, 1.5, h)).toBe("full");
    expect(pickSnap(330, -1.5, h)).toBe("peek");
  });
});

describe("rubberband", () => {
  it("sigue al dedo dentro de los topes y resiste fuera", () => {
    expect(rubberband(300, 188, 600)).toBe(300);
    const above = rubberband(700, 188, 600);
    expect(above).toBeGreaterThan(600);
    expect(above).toBeLessThan(700);
    const below = rubberband(88, 188, 600);
    expect(below).toBeLessThan(188);
    expect(below).toBeGreaterThan(88);
  });
});
