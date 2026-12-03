import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionSetting } from "./MotionSetting";

const mockMatchMedia = (reduced: boolean) => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion") ? reduced : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
};

describe("<MotionSetting />", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-motion");
    mockMatchMedia(false);
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-motion");
  });

  it("toggles Reduce motion, updates data-motion on root and persists in storage", async () => {
    render(<MotionSetting />);
    const toggle = screen.getByRole("switch", { name: "Reduce motion" }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    expect(screen.getByText("Stops decorative movement across Flump.")).toBeDefined();

    await userEvent.click(toggle);
    expect(toggle.checked).toBe(true);
    expect(document.documentElement.getAttribute("data-motion")).toBe("reduce");
    expect(localStorage.getItem("flump-motion")).toBe("reduce");

    await userEvent.click(toggle);
    expect(toggle.checked).toBe(false);
    expect(document.documentElement.getAttribute("data-motion")).toBeNull();
    expect(localStorage.getItem("flump-motion")).toBeNull();
  });

  it("notes the device setting when prefers-reduced-motion is already active", () => {
    mockMatchMedia(true);
    render(<MotionSetting />);
    expect(screen.getByText("Your device already asks for reduced motion.")).toBeDefined();
  });
});
