import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { MONEY_AREAS } from "../../utils/featureAreas";
import { AreaPills } from "./AreaPills";

describe("AreaPills", () => {
  it("links the five areas in the app's order, each with its orb", () => {
    render(<AreaPills tone="card" />);
    const strip = screen.getByTestId("area-strip");
    const links = within(strip).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(MONEY_AREAS.map((a) => a.path));
    expect(strip.querySelectorAll("[data-glass-orb]")).toHaveLength(5);
    expect(within(strip).queryByRole("link", { current: "page" })).toBeNull();
    expect(screen.queryByText("You are here")).toBeNull();
  });

  it("marks the current area, and only it", () => {
    render(<AreaPills current="pay" tone="canvas" />);
    const current = screen.getByRole("link", { current: "page" });
    expect(current.getAttribute("href")).toBe("/features/pay");
    expect(screen.getAllByRole("link", { current: "page" })).toHaveLength(1);
    // No "You are here" text (owner feedback, 20 Dec 2026): the pill's name is all it says.
    expect(current.textContent).not.toContain("You are here");
    expect(screen.queryByText("You are here")).toBeNull();
  });

  it("ends each pill to another page with an arrow, and the current page's pill with none", () => {
    render(<AreaPills current="pay" tone="card" />);
    const links = within(screen.getByTestId("area-strip")).getAllByRole("link");
    for (const link of links) {
      const arrow = link.querySelector(".lucide-arrow-right");
      if (link.getAttribute("aria-current") === "page") {
        expect(arrow).toBeNull();
      } else {
        expect(arrow?.getAttribute("aria-hidden")).toBe("true");
      }
    }
    expect(links.filter((link) => link.querySelector(".lucide-arrow-right"))).toHaveLength(4);
    // The arrow is decoration: each name stays the area's name and nothing more.
    expect(screen.getByRole("link", { name: "Debt and borrowing" }).getAttribute("href")).toBe(
      "/features/debt-and-borrowing",
    );
  });

  it("answers a hover or focus on a pill to another page: firmer edge, sunken fill, name underlined", () => {
    render(<AreaPills tone="card" />);
    const link = within(screen.getByTestId("area-strip")).getAllByRole("link")[0];
    const classes = link?.getAttribute("class") ?? "";
    expect(classes).toContain("cursor_pointer");
    const onHover = "[&:not([aria-current=page]):is(:hover,_:focus-visible)]";
    expect(classes).toContain(`${onHover}:bd-c_border.strong`);
    expect(classes).toContain(`${onHover}:bg-c_surface.sunken`);
    expect(classes).toContain(
      "[&:not([aria-current=page]):is(:hover,_:focus-visible)_[data-pill-name]]:td_underline",
    );
    expect(link?.querySelector("[data-pill-name]")?.textContent).toBe(MONEY_AREAS[0]?.name);
  });
});

describe("AreaPills while some areas are not open to everyone (rollout flags)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("tags each closed area's pill Coming soon, read as part of its link", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "budget"]);
    render(<AreaPills current="pay" tone="card" />);
    expect(screen.getByRole("link", { name: "Accounts Coming soon" })).toBeDefined();
    expect(screen.getByRole("link", { name: /^Budget$/ })).toBeDefined();
    expect(screen.getAllByText("Coming soon")).toHaveLength(3);
  });
});
