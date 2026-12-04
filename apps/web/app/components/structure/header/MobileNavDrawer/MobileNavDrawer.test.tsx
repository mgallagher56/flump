import { fireEvent, screen } from "@testing-library/react";
import { vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import MobileNavDrawer, { currentFooterRow } from "./MobileNavDrawer";

const mockLocation = { pathname: "/", search: "" };
const beta = vi.hoisted(() => ({ inviteOnly: false }));
vi.mock("~/hooks/useInviteOnly", () => ({ useInviteOnly: () => beta.inviteOnly }));

vi.mock("react-router", async () => {
  const actual: Record<string, unknown> = await vi.importActual("react-router");
  return {
    ...actual,
    useLocation: () => mockLocation,
    // No data router here: no root data (signed out) and an inert reload (audit slice 8).
    useRouteLoaderData: () => undefined,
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

vi.mock("~/components/navigation/UserLogin", () => ({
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

  test("links Settings, Connect AI and Free calculators for signed-in users", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const hrefs = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(hrefs).toContain("/app/profile");
    expect(hrefs).toContain("/app/profile?tab=ai_connections");
    expect(hrefs).toContain("/tools");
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

  test("signed in, leaves out the bottom bar's pages (owner ruling: no second list)", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const hrefs = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    for (const href of ["/", "/app/accounts", "/app/budget", "/app/take-home"]) {
      expect(hrefs).not.toContain(href);
    }
  });

  test("lists Debt for signed-in users", () => {
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    expect(screen.getAllByText("debt").length).toBeGreaterThan(0);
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

describe("<MobileNavDrawer /> sandbox", () => {
  test("lists only what the bottom bar does not, all disabled for a signed-out visitor", () => {
    customRender(<MobileNavDrawer sandbox isOpen={true} user={null} onClose={vi.fn()} />);
    // Home, Accounts, Budget and Pay are in the bottom bar, so not repeated here.
    for (const key of ["budget", "accounts", "takeHome"]) {
      expect(screen.queryByTestId(`nav-disabled-${key}`)).toBeNull();
    }
    expect(screen.queryByRole("link", { name: /home/i })).toBeNull();
    for (const key of ["debt", "savings", "pension", "mortgage", "tax"]) {
      const item = screen.getByTestId(`nav-disabled-${key}`) as HTMLButtonElement;
      expect(item.getAttribute("aria-disabled")).toBe("true");
      expect(item.disabled).toBe(false);
      expect(item.textContent).toMatch(/signUpToOpen/);
    }
  });

  test("puts a Sign up link first and keeps disabled items inside the focus trap", () => {
    customRender(<MobileNavDrawer sandbox isOpen={true} user={null} onClose={vi.fn()} />);
    const signUp = screen.getByRole("link", { name: /signUp/ });
    expect(signUp.getAttribute("href")).toBe("/signup");
    const dialog = screen.getByTestId("mobile-nav-drawer");
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
    );
    expect(focusable).toContain(screen.getByTestId("nav-disabled-debt"));
    // Wrapping Tab from the last focusable element returns to the first (the close button).
    const last = focusable[focusable.length - 1];
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(focusable[0]);
  });

  test("offers no Sign up link in the sandbox while the beta is invite-only", () => {
    beta.inviteOnly = true;
    try {
      customRender(<MobileNavDrawer sandbox isOpen={true} user={null} onClose={vi.fn()} />);
      expect(screen.queryByRole("link", { name: /signUp/ })).toBeNull();
    } finally {
      beta.inviteOnly = false;
    }
  });

  test("shows only Home when signed out outside the sandbox", () => {
    customRender(<MobileNavDrawer isOpen={true} user={null} onClose={vi.fn()} />);
    expect(screen.queryByTestId("nav-disabled-debt")).toBeNull();
  });
});

describe("<MobileNavDrawer /> current page", () => {
  afterEach(() => {
    mockLocation.pathname = "/";
    mockLocation.search = "";
  });

  test.each([
    ["/app/profile", "", "settings"],
    ["/app/profile", "?tab=security", "settings"],
    ["/app/profile", "?tab=ai_connections", "connectAi"],
    ["/tools", "", "tools"],
    ["/tools/mortgage-overpayment-vs-isa-calculator", "", "tools"],
    ["/app/mortgage", "", undefined],
    ["/app/budget", "", undefined],
    ["/toolsmith", "", undefined],
  ])("%s%s marks %s", (pathname, search, row) => {
    expect(currentFooterRow(pathname, search)).toBe(row);
  });

  test("marks only the current footer row, so Settings and Connect AI never both show current", () => {
    mockLocation.pathname = "/app/profile";
    mockLocation.search = "?tab=ai_connections";
    customRender(<MobileNavDrawer isOpen={true} user={{ id: "1" }} onClose={vi.fn()} />);
    const current = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.getAttribute("href"))).toEqual([
      "/app/profile?tab=ai_connections",
    ]);
  });
});
