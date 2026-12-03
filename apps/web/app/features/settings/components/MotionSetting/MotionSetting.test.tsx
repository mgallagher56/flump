import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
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
    const toggle = screen.getByRole<HTMLInputElement>("switch", { name: "Reduce motion" });
    expect(toggle.checked).toBe(false);
    expect(
      screen.getByText(
        "Stops the slow movement of the decorative orbs in page headers. Your figures never move either way.",
      ),
    ).toBeDefined();

    await userEvent.click(toggle);
    expect(toggle.checked).toBe(true);
    expect(document.documentElement.getAttribute("data-motion")).toBe("reduce");
    expect(localStorage.getItem("flump-motion")).toBe("reduce");

    await userEvent.click(toggle);
    expect(toggle.checked).toBe(false);
    expect(document.documentElement.getAttribute("data-motion")).toBeNull();
    expect(localStorage.getItem("flump-motion")).toBeNull();
  });

  it("is a compact card: the Motion heading beside the switch, sized to its content, stacked on phones", () => {
    render(<MotionSetting />);
    const section = screen.getByRole("region", { name: "Motion" });
    // The heading and the switch only: no second line under the heading (prototype r4 section 10).
    expect(
      section.querySelector("h2")?.nextElementSibling?.querySelector('[role="switch"]'),
    ).not.toBeNull();
    const card = section.querySelector<HTMLElement>("[data-card]");
    expect(card.className).toContain("d_inline-grid");
    expect(card.className).toContain("grid-tc_auto_auto");
    // Under sm the heading drops above the switch, so a 320px screen never scrolls sideways.
    expect(card.className).toContain("smDown:grid-tc_minmax(0,_1fr)");
    // At most the sizes token nearest the prototype's 640px (2xl, 672px): no raw width.
    expect(card.className).toContain("max-w_2xl");
  });

  it("notes the device setting when prefers-reduced-motion is already active", () => {
    mockMatchMedia(true);
    render(<MotionSetting />);
    expect(screen.getByText("Your device already asks for reduced motion.")).toBeDefined();
  });
});
