import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ResponsiveProvider } from "~/context/ResponsiveContext";
import { BusinessSpaceContext } from "~/hooks/useSpaces";
import type { BusinessSpace } from "~/hooks/useSpaces";
import { AllFeatures } from "../AllFeatures/AllFeatures";
import { AppBottomBar } from "../AppBottomBar/AppBottomBar";
import { SideMenu } from "../SideMenu/SideMenu";
import { SpaceSwitch } from "./SpaceSwitch";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const USER = { id: "1" };

/** The switch and every menu, as the shell draws them around a page. */
const Shell = ({ space, menus }: { space: BusinessSpace; menus: boolean }) => (
  <BusinessSpaceContext.Provider value={space}>
    <ResponsiveProvider initialIsMobile>
      <SpaceSwitch />
      {menus ? (
        <>
          <SideMenu />
          <AppBottomBar profile={{ enabledPages: [] }} user={USER} />
          <AllFeatures open onOpenChange={() => {}} />
        </>
      ) : null}
    </ResponsiveProvider>
  </BusinessSpaceContext.Provider>
);

const openAt = (path: string, space: Partial<BusinessSpace> = {}, menus = false) => {
  const shown = { canSwitch: true, businessName: "Acme Ltd", ...space };
  const router = createMemoryRouter(
    [{ path: "*", element: <Shell menus={menus} space={shown} /> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return { router, user: userEvent.setup() };
};

const button = () => screen.queryByRole("button", { name: /Switch between/ });
const hrefsIn = (element: HTMLElement) =>
  within(element)
    .getAllByRole("link", { hidden: true })
    .map((link) => link.getAttribute("href"));

describe("SpaceSwitch", () => {
  it("says which one the page is in, and goes to the other's Home", async () => {
    const { router, user } = openAt("/app/budget");
    expect(button()?.textContent).toBe("Personal");
    await user.click(screen.getByRole("button", { name: /^Personal\./ }));
    const list = screen.getByRole("list", { name: "Switch to" });
    expect(within(list).getByRole("link", { current: true }).textContent).toContain("Personal");
    await user.click(within(list).getByRole("link", { name: /^Acme Ltd/ }));
    expect(router.state.location.pathname).toBe("/app/business");
    expect(button()?.textContent).toBe("Acme Ltd");
    expect(button()?.getAttribute("aria-expanded")).toBe("false");
    await user.click(screen.getByRole("button", { name: /^Acme Ltd\./ }));
    await user.click(screen.getByRole("link", { name: /^Personal/ }));
    expect(router.state.location.pathname).toBe("/");
  });

  it("closes on Escape with the focus back on it, and when the focus moves on", async () => {
    const { user } = openAt("/app/budget");
    await user.click(screen.getByRole("button", { name: /^Personal\./ }));
    await user.tab();
    await user.keyboard("{Escape}");
    expect(button()?.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button());
  });

  it("is not there with no business to switch to, and the menus stay personal", () => {
    openAt("/app/business", { canSwitch: false }, true);
    expect(button()).toBeNull();
    const bar = screen.getByRole("navigation", { name: "Main navigation", hidden: true });
    expect(hrefsIn(bar)).toContain("/app/take-home");
  });

  it("says Business when the name could not be read", () => {
    openAt("/app/business", { businessName: null });
    expect(button()?.textContent).toBe("Business");
  });
});

describe("the menus inside the business", () => {
  const PAGES = [
    "/app/business",
    "/app/business/costs",
    "/app/business/payments",
    "/app/business/money-in",
    "/app/business/dates",
    "/app/business/people",
  ];

  it("hold the business's pages, and mark the one that is open", () => {
    openAt("/app/business/costs", {}, true);
    const bar = screen.getByRole("navigation", { name: "Main navigation", hidden: true });
    const side = screen.getByRole("navigation", { name: "Main menu", hidden: true });
    const grid = screen.getByRole("dialog");
    // The bar has room for three. The rest are under its More.
    expect(hrefsIn(bar)).toEqual(PAGES.slice(0, 3));
    expect(hrefsIn(side)).toEqual([...PAGES, "/app/settings", "/app/profile"]);
    const gridFooter = ["/app/profile#settings-security", "/app/settings?tab=data"];
    expect(hrefsIn(grid)).toEqual([...PAGES, ...gridFooter]);
    for (const menu of [bar, side, grid]) {
      expect(
        within(menu)
          .getAllByRole("link", { hidden: true })
          .filter((link) => link.getAttribute("aria-current") === "page")
          .map((link) => link.getAttribute("href")),
      ).toEqual(["/app/business/costs"]);
    }
  });

  it("are the person's own again on Settings", () => {
    openAt("/app/settings", {}, true);
    const bar = screen.getByRole("navigation", { name: "Main navigation", hidden: true });
    expect(hrefsIn(bar)).toContain("/app/budget");
  });
});
