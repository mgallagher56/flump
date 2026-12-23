import { FEATURE_KEYS } from "@flump/api-contract";
import { fireEvent, screen, within } from "@testing-library/react";
import { vi } from "vite-plus/test";
import { AUTH_NAV_ROUTES, bottomBarTabs, filterNavRoutes } from "~/components/navigation/navConfig";
import type { PhoneBarProfile } from "~/components/navigation/navConfig";
import customRender from "~/testUtils/customRender";
import MobileNavDrawer, {
  barRoutesOf,
  currentFooterRow,
  drawerFooterRows,
  drawerLayout,
  withoutBarPages,
} from "./MobileNavDrawer";

const mockLocation = { pathname: "/", search: "" };
const mockRootData = {
  current: undefined as
    | { userProfile?: { employmentType?: string | null; enabledPages?: Array<string> } }
    | undefined,
};

vi.mock("react-router", async () => {
  const actual: Record<string, unknown> = await vi.importActual("react-router");
  return {
    ...actual,
    useLocation: () => mockLocation,
    useRouteLoaderData: () => mockRootData.current,
    useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
    Link: ({ children, to, onClick, className, "aria-current": ariaCurrent }: any) => (
      <a aria-current={ariaCurrent} className={className} href={to} onClick={onClick}>
        {children}
      </a>
    ),
    Form: ({ children, action, method, className }: any) => (
      <form action={action} className={className} method={method}>
        {children}
      </form>
    ),
    NavLink: ({ children, to, onClick }: any) => (
      <a href={to} onClick={onClick}>
        {children}
      </a>
    ),
  };
});

vi.mock("~/components/navigation/UserLogin/UserLogin", () => ({
  default: () => <div>UserLogin</div>,
}));

vi.mock("~/components/navigation/renderHomeLogoLink", () => ({
  renderHomeLogoLink: () => <div>HomeLogo</div>,
}));

/** The drawer's hover: a surface.subtle fill under text.primary; no edge, outline or mint ink. */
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

describe("<MobileNavDrawer />", () => {
  test("does not render when isOpen is false", () => {
    const { container } = customRender(<MobileNavDrawer isOpen={false} onClose={vi.fn()} />);
    expect(container.querySelector("[data-testid='mobile-nav-drawer']")).toBeNull();
  });

  test("renders drawer and calls onClose when backdrop or close button is clicked", () => {
    const onClose = vi.fn();
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={onClose} />);

    expect(screen.getByTestId("mobile-nav-drawer")).not.toBeNull();
    const closeBtn = screen.getByLabelText("Close navigation menu");
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = screen.getByTestId("mobile-drawer-backdrop");
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("<MobileNavDrawer /> keyboard", () => {
  test("Escape closes the drawer and the close button receives focus", () => {
    const onClose = vi.fn();
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={onClose} />);
    expect(document.activeElement).toBe(screen.getByLabelText("Close navigation menu"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("links Accounts, Settings, Add or remove features, Connect AI, Calculators, Money guides and the help page for signed-in users", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const grid = screen.getByTestId("mobile-drawer-footer-grid");
    const rows = within(grid)
      .getAllByRole("link")
      .map((l) => [l.textContent, l.getAttribute("href")]);
    expect(rows).toEqual([
      ["accounts", "/app/accounts"],
      ["settings", "/app/settings"],
      ["whatYouUse", "/app/settings?tab=what-you-use"],
      ["connectAi", "/app/settings?tab=connect-ai"],
      ["calculators", "/tools"],
      ["moneyGuides", "/learn"],
      ["moneyHelp", "/learn/help"],
    ]);
  });

  test("signed in, puts footer destinations in a 2-column grid with stamps and keeps Sign out apart at the foot", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const grid = screen.getByTestId("mobile-drawer-footer-grid");
    // Two columns while a tile fits "Calculators" (8.5rem), one on a 320px phone (240px of room).
    expect(grid.className).toContain("grid-tc_repeat(auto-fit,_minmax(min(100%,_8.5rem),_1fr))");
    expect(grid.querySelectorAll("[data-tile-tone='teal']").length).toBeGreaterThanOrEqual(3);
    const navMenu = screen.getByTestId("nav-menu-mobile");
    expect(navMenu.querySelectorAll("[data-tile-tone='teal']").length).toBeGreaterThan(0);

    const signOut = screen.getByRole("button", { name: "logOut" });
    expect(grid.contains(signOut)).toBe(false);
    expect(signOut.closest("form")?.getAttribute("action")).toBe("/logout");
    expect(signOut.closest("form")?.getAttribute("method")).toBe("post");
    expect(signOut.querySelector("svg")).not.toBeNull();
    expect(screen.queryByText("UserLogin")).toBeNull();
  });

  test("footer tiles are bordered canvas tiles with a plain fill on hover; the current one the mint pill", () => {
    mockLocation.pathname = "/tools";
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const links = Array.from(
      screen.getByTestId("mobile-drawer-footer-grid").querySelectorAll("a"),
    ) as Array<HTMLElement>;
    const current = links.find((a) => a.getAttribute("aria-current") === "page");
    const other = links.find((a) => a !== current);
    if (!current || !other) {
      throw new Error("Footer tiles missing");
    }
    const tile = other.className.split(" ");
    expect(tile).toContain("bg_surface.canvas");
    expect(tile).toContain("bd-c_border");
    // 50px tall as the prototype's tiles (12px above and below the 24px stamp, the 1px border).
    expect(tile).toContain("min-h_11");
    expect(tile).toContain("py_3");
    expect(tile).toContain("textStyle_body.sm");
    expect(tile).toContain("fw_bold");
    expectDrawerFillHover(tile);
    // The label may wrap inside its tile rather than run past the border.
    const label = other.querySelector<HTMLElement>("span:not([data-tile-tone])");
    expect(label.className).toContain("flex-d_column");
    expect(label.className).toContain("min-w_0");
    expect(label.className).toContain("break-word");
    expect(current.className).toContain("bg_primary.subtle");
    expect(current.className).toContain("bg-i_token(gradients.navPill)");
    mockLocation.pathname = "/";
  });

  test("Sign out is a quiet full-width row 48px tall, with the same hover, never the current pill", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const signOutButton = screen.getByRole("button", { name: "logOut" });
    const signOut = signOutButton.className.split(" ");
    expect(signOut).toContain("w_100%");
    expect(signOut).toContain("min-h_12");
    expect(signOut).toContain("textStyle_body.md");
    expect(signOut).toContain("fw_bold");
    // Sign out sits the footer's 12px gap under the tiles, as close as the prototype's (measured
    // against menu-open at 390), so the tiles start where the prototype's second row does.
    expect(
      signOutButton
        .closest("form")
        ?.className.split(" ")
        .some((c) => c.startsWith("mt_")),
    ).toBe(false);
    expectDrawerFillHover(signOut);
    expect(signOut).not.toContain("bg_primary.subtle");
  });

  test("signed out, the footer keeps the sign-in links", () => {
    customRender(<MobileNavDrawer isOpen={true} user={null} onClose={vi.fn()} />);
    expect(screen.getByText("UserLogin")).toBeDefined();
    expect(screen.queryByRole("button", { name: "logOut" })).toBeNull();
  });

  test("signed in, lists Home and every page, as tablets have no other menu", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const hrefs = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    // Below navWide the drawer is the only menu. The phone bar's pages hide below the nav
    // breakpoint (see drawerLayout), so phones still get no second list.
    for (const href of ["/", "/app/budget", "/app/take-home", "/app/savings", "/app/debt"]) {
      expect(hrefs).toContain(href);
    }
    // Accounts is listed once, as the first footer row, not as a page group.
    expect(hrefs.filter((href) => href === "/app/accounts")).toHaveLength(1);
  });

  test("lists Debt for signed-in users", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    expect(screen.getAllByText("debt").length).toBeGreaterThan(0);
  });

  test("shows Work log and invoicing only when signed in with the invoicing switch on", () => {
    mockRootData.current = undefined;
    const { rerender } = customRender(
      <MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />,
    );
    expect(screen.queryByRole("link", { name: /invoicing/i })).toBeNull();

    mockRootData.current = { userProfile: { employmentType: "employed" } };
    rerender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    expect(screen.queryByRole("link", { name: /invoicing/i })).toBeNull();

    // Self-employed main work, or Self Assessment on, no longer bring it (owner, 16 Dec 2026).
    mockRootData.current = {
      userProfile: { employmentType: "self-employed", enabledPages: ["accounts", "budget", "tax"] },
    };
    rerender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    expect(screen.queryByRole("link", { name: /invoicing/i })).toBeNull();

    mockRootData.current = {
      userProfile: {
        employmentType: "employed",
        enabledPages: ["accounts", "budget", "invoicing"],
      },
    };
    rerender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    expect(screen.getByRole("link", { name: /invoicing/i }).getAttribute("href")).toBe(
      "/app/invoicing",
    );

    rerender(<MobileNavDrawer isOpen={true} user={null} onClose={vi.fn()} />);
    expect(screen.queryByRole("link", { name: /invoicing/i })).toBeNull();
    mockRootData.current = undefined;
  });
});

describe("<MobileNavDrawer /> modal behaviour", () => {
  test("is exposed as a modal dialog", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
  });

  test("Tab wraps from the last to the first control and Shift+Tab the other way", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog");
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  test("returns focus to the opener when closed", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const { rerender } = customRender(
      <MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />,
    );
    expect(document.activeElement).not.toBe(opener);
    rerender(<MobileNavDrawer isOpen={false} user={{ id: "1" }} onClose={vi.fn()} />);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe("<MobileNavDrawer /> signed out", () => {
  test("lists Home, Calculators and Money guides, and no app pages", () => {
    customRender(<MobileNavDrawer isOpen={true} user={null} onClose={vi.fn()} />);
    expect(screen.getByRole("link", { name: /home/i }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: /calculators/i }).getAttribute("href")).toBe("/tools");
    expect(screen.getByRole("link", { name: /guides/i }).getAttribute("href")).toBe("/learn");
    expect(screen.queryByRole("link", { name: /debt/i })).toBeNull();
    expect(screen.queryByTestId("nav-disabled-debt")).toBeNull();
  });
});

describe("<MobileNavDrawer /> current page", () => {
  afterEach(() => {
    mockLocation.pathname = "/";
    mockLocation.search = "";
  });

  test.each([
    ["/app/settings", "", "settings"],
    ["/app/settings", "?tab=security", "settings"],
    ["/app/settings", "?tab=what-you-use", "whatYouUse"],
    ["/app/settings", "?tab=connect-ai", "connectAi"],
    ["/app/settings", "?tab=ai_connections", "connectAi"],
    ["/app/profile", "", "settings"],
    ["/app/settingsx", "", undefined],
    ["/tools", "", "tools"],
    ["/tools/mortgage-overpayment-vs-isa-calculator", "", "tools"],
    ["/learn", "", "learn"],
    ["/learn/reading-your-payslip", "", "learn"],
    ["/learn/help", "", "moneyHelp"],
    ["/learn/help-with-living-costs", "", "learn"],
    ["/learning", "", undefined],
    ["/app/mortgage", "", undefined],
    ["/app/budget", "", undefined],
    ["/toolsmith", "", undefined],
  ])("%s%s marks %s", (pathname, search, row) => {
    expect(currentFooterRow(pathname, search)).toBe(row);
  });

  test("marks only the current footer row, so Settings and Connect AI never both show current", () => {
    mockLocation.pathname = "/app/settings";
    mockLocation.search = "?tab=connect-ai";
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const current = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.getAttribute("href"))).toEqual([
      "/app/settings?tab=connect-ai",
    ]);
  });
});

/** Every listed group and row with where it hides: [key, hide, child keys with theirs]. */
const layoutFor = (profile: PhoneBarProfile) => {
  const routes = filterNavRoutes(AUTH_NAV_ROUTES, profile.enabledPages ?? []);
  const { routes: listed, hideAt } = drawerLayout(routes, barRoutesOf(bottomBarTabs(profile)));
  return listed.map((route) => [
    route.key,
    hideAt(route) ?? "shown",
    (route.children ?? []).map((child) => `${child.key}:${hideAt(child) ?? "shown"}`),
  ]);
};

describe("drawerLayout: the signed-in drawer beside the person's phone tabs", () => {
  it("with the default tabs lists Home and every page, hiding the bar's pages on phones only", () => {
    // Bar: Home, Budget, Pay, Savings (Pay is one page until Self Assessment or invoicing is on).
    // Below navWide the drawer is the only menu, so tablets see
    // every page; phones see what the bar does not show.
    expect(layoutFor({ phoneTabs: null, enabledPages: [] })).toEqual([
      ["home", "navCollapsed", []],
      ["budget", "navCollapsed", []],
      ["taxAndPay", "navCollapsed", []],
      ["savingsAndPension", "shown", ["savings:navCollapsed", "pension:shown", "retirement:shown"]],
      ["borrowing", "shown", ["debt:shown", "mortgage:shown", "mortgageEstimates:shown"]],
    ]);
  });

  it("a picked page hides on phones only; a page that left the bar shows on phones again", () => {
    // Bar: Pension, Debt, Budget. Pay left the bar, so it shows on phones too.
    expect(layoutFor({ phoneTabs: ["pension", "debt", "budget"], enabledPages: [] })).toEqual([
      ["home", "navCollapsed", []],
      ["budget", "navCollapsed", []],
      ["taxAndPay", "shown", []],
      ["savingsAndPension", "shown", ["savings:shown", "pension:navCollapsed", "retirement:shown"]],
      ["borrowing", "shown", ["debt:navCollapsed", "mortgage:shown", "mortgageEstimates:shown"]],
    ]);
  });

  it("a group whose every page is a tab hides on phones and stays for tablets", () => {
    const layout = layoutFor({ phoneTabs: ["savings", "pension", "retirement"], enabledPages: [] });
    expect(layout.find(([key]) => key === "savingsAndPension")).toEqual([
      "savingsAndPension",
      "navCollapsed",
      ["savings:navCollapsed", "pension:navCollapsed", "retirement:navCollapsed"],
    ]);
  });

  it("Tax as a tab: Self Assessment hides on phones, Pay's other pages show", () => {
    // The invoicing switch brings Work log and invoicing into Pay.
    const layout = layoutFor({
      phoneTabs: ["tax", "accounts", "budget"],
      enabledPages: ["accounts", "budget", "tax", "invoicing"],
    });
    expect(layout.find(([key]) => key === "taxAndPay")).toEqual([
      "taxAndPay",
      "shown",
      ["takeHome:shown", "tax:navCollapsed", "invoicing:shown"],
    ]);
  });

  it("on phones lists exactly what withoutBarPages lists", () => {
    for (const phoneTabs of [
      null,
      ["pension", "debt", "budget"],
      ["tax", "accounts", "budget"],
    ] as const) {
      const profile = { phoneTabs: phoneTabs === null ? null : [...phoneTabs], enabledPages: [] };
      const routes = filterNavRoutes(AUTH_NAV_ROUTES, []);
      const bar = barRoutesOf(bottomBarTabs(profile));
      const { routes: listed, hideAt } = drawerLayout(routes, bar);
      const onPhones = listed.flatMap((route) => {
        if (hideAt(route)) {
          return [];
        }
        const children = route.children?.filter((child) => !hideAt(child));
        return [
          route.children ? `${route.key}(${children?.map((c) => c.key).join(",")})` : route.key,
        ];
      });
      const expected = withoutBarPages(routes, bar).map((route) =>
        route.children ? `${route.key}(${route.children.map((c) => c.key).join(",")})` : route.key,
      );
      expect(onPhones).toEqual(expected);
    }
  });
});

const footerRowsFor = (phoneTabs: PhoneBarProfile["phoneTabs"]) =>
  drawerFooterRows(barRoutesOf(bottomBarTabs({ phoneTabs, enabledPages: [] }))).map(
    (row) => `${row.key}:${row.hide ?? "shown"}`,
  );

describe("drawerFooterRows: what the header and the phone bar already show leaves the footer", () => {
  it("with the default tabs Accounts shows on phones and hides where the header holds it", () => {
    expect(footerRowsFor(null)).toEqual([
      "accounts:navInline",
      "settings:shown",
      "whatYouUse:shown",
      "connectAi:shown",
      "tools:shown",
      "learn:shown",
      "moneyHelp:shown",
    ]);
  });

  it("marks a row whose area is not open yet coming soon, Accounts still left to the header from the nav breakpoint", () => {
    const features = FEATURE_KEYS.filter((key) => key !== "accountsList" && key !== "connectAi");
    const rows = drawerFooterRows(barRoutesOf(bottomBarTabs(null, features)), features).map(
      (row) => `${row.key}:${row.hide ?? "shown"}:${row.comingSoon ? "soon" : "open"}`,
    );
    expect(rows).toEqual([
      "accounts:navInline:soon",
      "settings:shown:open",
      "whatYouUse:shown:open",
      "connectAi:shown:soon",
      "tools:shown:open",
      // Public reading, open to everyone: no rollout flag, never coming soon.
      "learn:shown:open",
      "moneyHelp:shown:open",
    ]);
  });

  it("leaves Accounts out when it is a picked tab, so it never shows twice", () => {
    expect(footerRowsFor(["accounts", "budget", "takeHome"])).toEqual([
      "settings:shown",
      "whatYouUse:shown",
      "connectAi:shown",
      "tools:shown",
      "learn:shown",
      "moneyHelp:shown",
    ]);
  });
});
