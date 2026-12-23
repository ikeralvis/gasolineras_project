import { describe, expect, it } from "vitest";
import { fillCost } from "./compare";

describe("fillCost", () => {
  it("una más barata pero lejana puede salir más cara", () => {
    const near = fillCost({ id: "1", price: 1.5, distanceKm: 1 }, 40, 6)!;
    const far = fillCost({ id: "2", price: 1.48, distanceKm: 15 }, 40, 6)!;
    expect(far.tank).toBeLessThan(near.tank);
    expect(far.total).toBeGreaterThan(near.total);
  });
  it("sin precio no hay coste", () => {
    expect(fillCost({ id: "1", price: null, distanceKm: 1 }, 40, 6)).toBeNull();
  });
});
