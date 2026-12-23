import { describe, it, expect } from "vitest";
import { parseFuelParam, parseBrandParam } from "./filterParams";
import { BRANDS } from "../data/brands";

describe("parseFuelParam", () => {
  it("acepta los combustibles conocidos y descarta el resto", () => {
    expect(parseFuelParam("diesel")).toBe("diesel");
    expect(parseFuelParam("gasoil")).toBeNull();
    expect(parseFuelParam(null)).toBeNull();
  });
});

describe("parseBrandParam", () => {
  it("acepta mine y marcas conocidas", () => {
    expect(parseBrandParam("mine")).toBe("mine");
    expect(parseBrandParam(BRANDS[0].id)).toBe(BRANDS[0].id);
    expect(parseBrandParam("marca-inventada")).toBeNull();
  });
});
