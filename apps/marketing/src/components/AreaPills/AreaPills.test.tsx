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
    expect(within(current).getByText("You are here")).toBeDefined();
    expect(screen.getAllByText("You are here")).toHaveLength(1);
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
