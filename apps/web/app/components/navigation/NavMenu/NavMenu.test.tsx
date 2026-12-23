import { PiggyBank } from "@flump/icons/web";
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { AUTH_NAV_ROUTES, filterNavRoutes } from "../navConfig";
import NavMenu from "./NavMenu";
import type { NavRouteItem } from "./NavMenu";

const mocks = vi.hoisted(() => ({
  pathname: "/app/pension",
}));

vi.mock("react-router", async () => {
  const actual: Record<string, unknown> = await vi.importActual("react-router");
  return {
    ...actual,
    useLocation: () => ({ pathname: mocks.pathname }),
    NavLink: ({ children, to, className, onClick }: any) => {
      const resolvedClass =
        typeof className === "function"
          ? className({ isActive: mocks.pathname === to })
          : className;
      return (
        <a className={resolvedClass} href={to} onClick={onClick}>
          {children}
        </a>
      );
    },
  };
});

/**
 * The drawer's hover (coordinator ruling, 3 Dec 2026): a surface.subtle fill under text.primary,
 * a proven pair in both themes (TEXTS x SURFACES in packages/tokens/src/contrast.ts). No edge, no
 * outline and no mint ink, on a hover device only.
 */
function expectDrawerFillHover(classes: Array<string>) {
  const hover = classes.filter((c) => c.startsWith("[@media_(hover:_hover)]"));
  expect(
    hover.some((c) => c.endsWith(":not([aria-current='page']):hover]:bg_surface.subtle")),
  ).toBe(true);
  expect(hover.some((c) => c.endsWith(":not([aria-current='page']):hover]:c_text.primary"))).toBe(
    true,
  );
  // Normal colours: no edge, outline or mint ink.
  const normal = hover.filter((c) => !c.includes("highContrast"));
  for (const prop of ["bx-sh_", "bd-c_", "bd-w_", "ring", "outline", "c_primary"]) {
    expect(normal.filter((c) => c.includes(`:hover]:${prop}`))).toEqual([]);
  }
  // Forced colours drop the fill, so the hover keeps a cue there: a 1px Highlight outline inset by
  // its own width, on hover only. A focused row keeps its focus ring: the outline skips
  // :focus-visible, and no forced-colours outline sits on the bare hover selector.
  const forced = hover.filter((c) => c.includes("highContrast"));
  const outline = forced.filter((c) =>
    c.includes(":not([aria-current='page']):not(:focus-visible):hover]"),
  );
  expect(outline.some((c) => c.endsWith("_1px_solid_Highlight"))).toBe(true);
  expect(outline.some((c) => c.endsWith("_-1px"))).toBe(true);
  expect(forced.filter((c) => !c.includes(":not(:focus-visible)"))).toEqual([]);
}

describe("<NavMenu />", () => {
  const groupedRoutes: Array<NavRouteItem> = [
    { key: "budget", route: "/app/budget" },
    {
      key: "wealth",
      children: [
        {
          key: "savings",
          route: "/app/savings",
        },
        {
          key: "pension",
          route: "/app/pension",
        },
      ],
    },
    {
      key: "planning",
      children: [
        {
          key: "forecast",
          route: "/app/forecast",
        },
      ],
    },
  ];

  it("keeps Debt and borrowing a group with Mortgage estimates while the Mortgage page is off", () => {
    customRender(<NavMenu routes={filterNavRoutes(AUTH_NAV_ROUTES, ["debt"])} />);
    const panel = screen.getByRole("group", { name: "borrowing" });
    expect(
      within(panel)
        .getAllByRole("link")
        .map((l) => l.getAttribute("href")),
    ).toEqual(["/app/debt", "/app/mortgage-estimates"]);
  });

  it("renders grouped section headings over their links", () => {
    customRender(<NavMenu routes={groupedRoutes} />);

    expect(screen.getByTestId("nav-menu-mobile")).toBeDefined();
    expect(screen.getByText("wealth")).toBeDefined();
    expect(screen.getByText("savings")).toBeDefined();
    expect(screen.getByText("pension")).toBeDefined();
  });

  it("hides a group from navInline when hideAt says so", () => {
    customRender(
      <NavMenu
        hideAt={(item) => (item.key === "wealth" ? "navInline" : undefined)}
        routes={groupedRoutes}
      />,
    );
    const section = (name: string) => screen.getByText(name).parentElement?.className ?? "";
    expect(section("wealth")).toContain("navInline:d_none");
    expect(section("planning")).not.toContain("navInline:d_none");
  });

  it("hides a row below the nav breakpoint when the phone bar shows it", () => {
    customRender(
      <NavMenu
        hideAt={(item) => (item.key === "pension" ? "navCollapsed" : undefined)}
        routes={groupedRoutes}
      />,
    );
    const pension = screen.getByRole("link", { name: "pension" }).className;
    expect(pension).toContain("navCollapsed:d_none");
    expect(pension).not.toContain("navInline:d_none");
    expect(screen.getByRole("link", { name: "savings" }).className).not.toContain(
      "navCollapsed:d_none",
    );
  });

  it("each group is a labelled group, not a landmark, its rows' icons as small stamps", () => {
    const withIcons: Array<NavRouteItem> = [
      {
        key: "wealth",
        children: [{ key: "savings", route: "/app/savings", icon: PiggyBank }],
      },
    ];
    customRender(<NavMenu routes={withIcons} />);
    // A group, so the dialog does not fill up with one region landmark per group.
    expect(screen.queryAllByRole("region")).toHaveLength(0);
    const group = screen.getByRole("group", { name: "wealth" });
    const row = within(group).getByRole("link", { name: "savings" });
    const stamp = row.querySelector("[data-tile-tone]");
    expect(stamp?.getAttribute("data-size")).toBe("24");
    expect(stamp?.getAttribute("aria-hidden")).toBe("true");
    // Row labels are bold and enlarged to match the prototype. The group rhythm puts each label
    // and row where the prototype's drawer does at 390 (measured against menu-open): 6px between
    // groups, 6px between rows (54px from row to row), the label 2px over its first row.
    expect(screen.getByTestId("nav-menu-mobile").className.split(" ")).toContain("gap_1.5");
    expect(group.className.split(" ")).toContain("gap_1.5");
    const heading = group.firstElementChild?.className.split(" ");
    expect(heading).toContain("px_3");
    expect(heading).toContain("pt_2.5");
    expect(heading).toContain("pb_0.5");
    expect(heading).toContain("mt_1");
    expect(row.className.split(" ")).toContain("fs_lg");
    expect(row.className.split(" ")).toContain("fw_bold");
  });

  it("the current page is the raised mint pill; other rows take a plain fill on hover", () => {
    mocks.pathname = "/app/savings";
    customRender(<NavMenu routes={groupedRoutes} />);
    const current = screen.getByRole("link", { name: "savings" }).className;
    expect(current).toContain("bg_primary.subtle");
    expect(current).toContain("bg-i_token(gradients.navPill)");
    expect(current).toContain("bx-sh_navPill");
    // Forced colours drop the fill and the lit edge, so the current row keeps a system outline.
    expect(
      current.split(" ").some((c) => c.startsWith("highContrast:") && c.includes("Highlight")),
    ).toBe(true);
    const other = screen.getByRole("link", { name: "pension" }).className.split(" ");
    expectDrawerFillHover(other);
    // The current row keeps its fill, lit edge and mint ink, so the two differ by more than colour.
    expect(current).toContain("c_primary");
    mocks.pathname = "/app/pension";
  });

  it("renders the label key instead of the module key when a route sets one", () => {
    customRender(
      <NavMenu routes={[{ key: "tax", label: "selfAssessment", route: "/app/self-assessment" }]} />,
    );
    expect(screen.getByText("selfAssessment")).toBeDefined();
    expect(screen.queryByText("tax")).toBeNull();
  });
});
