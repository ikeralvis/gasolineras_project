import { describe, expect, it } from "vitest";
import { refuelAdvice } from "./advice";

const point = (date: string, price: number, fiable = true) => ({ fuel: "f", forecast_date: date, run_date: "2026-12-23", precio_predicho: price, fiable });

describe("refuelAdvice", () => {
  it("aconseja esperar si se prevé una bajada", () => {
    const advice = refuelAdvice([point("2026-12-24", 1.5), point("2026-12-26", 1.47)], 1.5, "2026-12-23");
    expect(advice).toMatchObject({ action: "wait", date: "2026-12-26" });
  });
  it("aconseja repostar hoy si se prevé una subida", () => {
    expect(refuelAdvice([point("2026-12-24", 1.53)], 1.5, "2026-12-23")?.action).toBe("today");
  });
  it("no afirma nada con un modelo poco fiable, aunque prevea cambios", () => {
    expect(refuelAdvice([point("2026-12-24", 1.3, false)], 1.5, "2026-12-23")).toMatchObject({ action: "same", reliable: false });
  });
  it("no hay consejo sin previsiones futuras", () => {
    expect(refuelAdvice([point("2026-12-20", 1.3)], 1.5, "2026-12-23")).toBeNull();
  });
});
