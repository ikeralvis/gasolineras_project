import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import OfflineBanner from "./OfflineBanner";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "es" } }) }));

describe("OfflineBanner", () => {
  it("aparece al perder la conexión", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    render(<OfflineBanner />);
    expect(screen.queryByRole("status")).toBeNull();

    online.mockReturnValue(false);
    act(() => void globalThis.dispatchEvent(new Event("offline")));

    expect(screen.getByRole("status").textContent).toBe("common.offline");
    online.mockRestore();
  });
});
