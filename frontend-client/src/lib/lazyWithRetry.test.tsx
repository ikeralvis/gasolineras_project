import { Suspense } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { lazyWithRetry } from "./lazyWithRetry";
import ChunkErrorBoundary from "../components/ChunkErrorBoundary";

describe("lazyWithRetry", () => {
  it("muestra el mensaje de error si el chunk falla tras haber recargado ya", async () => {
    sessionStorage.setItem("chunk-reload-once", "1");
    const Roto = lazyWithRetry(() => Promise.reject(new Error("chunk 404")));

    render(
      <ChunkErrorBoundary>
        <Suspense fallback={<p>cargando</p>}>
          <Roto />
        </Suspense>
      </ChunkErrorBoundary>,
    );

    expect(await screen.findByRole("alert")).toBeTruthy();
    sessionStorage.clear();
  });
});
