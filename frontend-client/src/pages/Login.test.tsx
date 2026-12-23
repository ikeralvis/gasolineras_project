import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Login from "./Login";

const { loginMock } = vi.hoisted(() => ({ loginMock: vi.fn() }));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ login: loginMock, loginWithGoogleCredential: vi.fn() }),
}));

vi.mock("@react-oauth/google", () => ({
  GoogleLogin: () => null,
}));

describe("Login", () => {
  it("anuncia el error de credenciales con role=alert y marca email y contraseña", async () => {
    loginMock.mockRejectedValueOnce(new Error("Credenciales incorrectas"));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const email = screen.getByPlaceholderText("tu@email.com");
    const password = screen.getByPlaceholderText("••••••••");
    await user.type(email, "ana@example.com");
    await user.type(password, "Clave-incorrecta1");
    fireEvent.submit(email.closest("form")!);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Credenciales incorrectas");
    await waitFor(() => expect(email.getAttribute("aria-invalid")).toBe("true"));
    expect(email.getAttribute("aria-describedby")).toBe(alert.id);
    expect(password.getAttribute("aria-invalid")).toBe("true");
    expect(password.getAttribute("aria-describedby")).toBe(alert.id);
  });
});
