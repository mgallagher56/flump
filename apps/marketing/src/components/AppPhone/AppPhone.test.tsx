import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { APP_PHONE_ALT, APP_PHONE_CAPTION, AppPhone } from "./AppPhone";
import { shotDark, shotLight } from "./AppPhone.styles";

describe("AppPhone", () => {
  it("shows the app's Home capture in a phone, one per theme, each described the same", () => {
    const { container } = render(<AppPhone />);
    const figure = screen.getByRole("figure");
    const shots = Array.from(container.querySelectorAll("[data-phone-frame] img"));
    expect(shots).toHaveLength(2);
    expect(shots.map((img) => img.getAttribute("alt"))).toEqual([APP_PHONE_ALT, APP_PHONE_ALT]);
    // Light capture first with the light class, dark second with the dark class: the page's theme
    // shows one and leaves the other undrawn.
    expect(shots.map((img) => img.getAttribute("src"))).toEqual([
      expect.stringContaining("home-light"),
      expect.stringContaining("home-dark"),
    ]);
    expect(shots.map((img) => img.className)).toEqual([shotLight, shotDark]);
    expect(within(figure).getByText(APP_PHONE_CAPTION)).toBeDefined();
  });

  it("says the figures are an example, in the caption and in each capture's description", () => {
    render(<AppPhone />);
    expect(screen.getByRole("figure").textContent).toMatch(/example figures/);
    for (const img of screen.getAllByRole("img")) {
      expect(img.getAttribute("alt")).toMatch(/example figures/);
    }
  });

  it("adds a class it is given to its own", () => {
    const { container } = render(<AppPhone className="extra" />);
    const classes = container.querySelector("[data-app-phone]")?.className.split(" ") ?? [];
    expect(classes).toContain("extra");
    expect(classes.length).toBeGreaterThan(1);
  });
});
