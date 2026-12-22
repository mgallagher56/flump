import { MOTION } from "@flump/copy/settings";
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

  it("is a section like every other setting: a heading, one line, then the switch in a card", () => {
    render(<MotionSetting />);
    const section = screen.getByRole("region", { name: "Motion" });
    expect(section.querySelector("h2")?.textContent).toBe("Motion");
    expect(section.textContent).toContain(MOTION.description);
    expect(section.querySelector('[data-card] [role="switch"]')).not.toBeNull();
  });

  it("notes the device setting when prefers-reduced-motion is already active", () => {
    mockMatchMedia(true);
    render(<MotionSetting />);
    expect(screen.getByText("Your device already asks for reduced motion.")).toBeDefined();
  });
});
